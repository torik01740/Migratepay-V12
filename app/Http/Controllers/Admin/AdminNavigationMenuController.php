<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BlogPost;
use App\Models\Category;
use App\Models\CmsPage;
use App\Models\KbCategory;
use App\Models\NavigationMenu;
use App\Models\NavigationMenuItem;
use App\Services\StaffAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminNavigationMenuController extends Controller
{
    public const CACHE_KEY = 'migratepay_public_navigation_menus_v1';

    public const LOCATIONS = [
        ['key' => 'header', 'label' => 'Header Menu', 'exclusive' => true],
        ['key' => 'footer', 'label' => 'Footer Menu', 'exclusive' => true],
        ['key' => 'footer_secondary', 'label' => 'Footer Secondary Menu', 'exclusive' => false],
        ['key' => 'mobile_quick', 'label' => 'Mobile Navigation Extras', 'exclusive' => false],
        ['key' => 'unassigned', 'label' => 'Unassigned / Draft Menu', 'exclusive' => false],
    ];

    /**
     * List all menus, display locations, and real available website pages/posts/categories.
     */
    public function index(): JsonResponse
    {
        $menus = NavigationMenu::with(['items' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')])
            ->orderByRaw("CASE location WHEN 'header' THEN 0 WHEN 'footer' THEN 1 ELSE 2 END")
            ->orderBy('id')
            ->get()
            ->map(fn (NavigationMenu $m) => $this->formatMenu($m));

        return response()->json([
            'success'         => true,
            'menus'           => $menus,
            'locations'       => self::LOCATIONS,
            'available_items' => $this->gatherAvailableItems(),
        ]);
    }

    /**
     * Retrieve single menu with ordered hierarchy tree.
     */
    public function show(int $id): JsonResponse
    {
        $menu = NavigationMenu::with(['items' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'menu'    => $this->formatMenu($menu),
        ]);
    }

    /**
     * Create a new custom navigation menu.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'        => 'required|string|max:120',
            'menu_type'   => 'nullable|string|max:40',
            'location'    => 'nullable|string|max:60',
            'description' => 'nullable|string|max:300',
            'is_active'   => 'nullable|boolean',
        ]);

        $baseSlug = Str::slug($validated['name']) ?: 'menu';
        $slug = $baseSlug;
        $i = 2;
        while (NavigationMenu::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$i}";
            $i++;
        }

        $location = $validated['location'] ?? 'unassigned';
        $isActive = (bool) ($validated['is_active'] ?? true);

        $menu = DB::transaction(function () use ($validated, $slug, $location, $isActive) {
            if ($isActive && in_array($location, ['header', 'footer'], true)) {
                NavigationMenu::where('location', $location)->update(['location' => 'unassigned', 'is_active' => false]);
            }

            return NavigationMenu::create([
                'name'         => trim($validated['name']),
                'slug'         => $slug,
                'location'     => $location,
                'menu_type'    => $validated['menu_type'] ?? ($location === 'footer' ? 'footer' : 'header'),
                'description'  => $validated['description'] ?? null,
                'is_active'    => $isActive,
                'is_published' => false,
                'version'      => 1,
                'created_by'   => Auth::id(),
                'updated_by'   => Auth::id(),
            ]);
        });

        StaffAccessService::recordActivity(
            Auth::user(),
            'menu.created',
            'Settings',
            NavigationMenu::class,
            $menu->id,
            null,
            ['name' => $menu->name, 'location' => $menu->location],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'menu'    => $this->formatMenu($menu->load('items')),
        ], 201);
    }

    /**
     * Persist complete menu structure, exact sort_order, and parent-child hierarchy atomically.
     */
    public function updateStructure(Request $request, int $id): JsonResponse
    {
        $menu = NavigationMenu::findOrFail($id);

        $validated = $request->validate([
            'name'        => 'required|string|max:120',
            'location'    => 'required|string|max:60',
            'menu_type'   => 'nullable|string|max:40',
            'description' => 'nullable|string|max:300',
            'is_active'   => 'nullable|boolean',
            'publish'     => 'nullable|boolean',
            'version'     => 'nullable|integer|min:1',
            'items'       => 'present|array',
        ]);

        if (isset($validated['version']) && (int) $validated['version'] !== (int) $menu->version) {
            return response()->json([
                'success' => false,
                'code'    => 'VERSION_CONFLICT',
                'message' => 'Another administrator modified this menu since you opened it. Please reload to merge changes.',
                'latest'  => $this->formatMenu($menu->load('items')),
            ], 409);
        }

        // Validate and flatten recursive tree safely before modifying DB
        try {
            $validatedTree = $this->validateTreeItems($validated['items'], 0);
        } catch (\InvalidArgumentException $ex) {
            return response()->json(['success' => false, 'message' => $ex->getMessage()], 422);
        }

        $prevSnapshot = [
            'name'        => $menu->name,
            'location'    => $menu->location,
            'items_count' => $menu->items()->count(),
            'version'     => $menu->version,
        ];

        $shouldPublish = (bool) ($validated['publish'] ?? $menu->is_published);
        $isActive = array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $menu->is_active;

        DB::transaction(function () use ($menu, $validated, $validatedTree, $shouldPublish, $isActive) {
            if ($isActive && $shouldPublish && in_array($validated['location'], ['header', 'footer'], true)) {
                NavigationMenu::where('id', '!=', $menu->id)
                    ->where('location', $validated['location'])
                    ->update(['location' => 'unassigned']);
            }

            $menu->update([
                'name'         => trim($validated['name']),
                'location'     => $validated['location'],
                'menu_type'    => $validated['menu_type'] ?? ($validated['location'] === 'footer' ? 'footer' : 'header'),
                'description'  => $validated['description'] ?? $menu->description,
                'is_active'    => $isActive,
                'is_published' => $shouldPublish,
                'version'      => (int) $menu->version + 1,
                'published_at' => $shouldPublish ? now() : $menu->published_at,
                'updated_by'   => Auth::id(),
            ]);

            // Rebuild menu item tree inside transaction strictly preserving exact sort_order & parent_id
            NavigationMenuItem::where('navigation_menu_id', $menu->id)->delete();

            $insertTree = function (array $nodes, ?int $parentId, int $depth) use (&$insertTree, $menu) {
                foreach ($nodes as $index => $node) {
                    $created = NavigationMenuItem::create([
                        'navigation_menu_id' => $menu->id,
                        'parent_id'          => $parentId,
                        'label'              => $node['label'],
                        'url'                => $node['url'],
                        'item_type'          => $node['item_type'],
                        'reference_id'       => $node['reference_id'],
                        'reference_slug'     => $node['reference_slug'],
                        'icon'               => $node['icon'],
                        'target'             => $node['target'],
                        'css_class'          => $node['css_class'],
                        'is_visible'         => $node['is_visible'],
                        'sort_order'         => $index,
                        'depth'              => $depth,
                    ]);

                    if (!empty($node['children'])) {
                        $insertTree($node['children'], $created->id, $depth + 1);
                    }
                }
            };

            $insertTree($validatedTree, null, 0);
        });

        Cache::forget(self::CACHE_KEY);

        $fresh = $menu->fresh(['items' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')]);

        StaffAccessService::recordActivity(
            Auth::user(),
            $shouldPublish ? 'menu.saved_and_published' : 'menu.saved_structure',
            'Settings',
            NavigationMenu::class,
            $menu->id,
            $prevSnapshot,
            [
                'name'        => $fresh->name,
                'location'    => $fresh->location,
                'items_count' => $fresh->items->count(),
                'version'     => $fresh->version,
            ],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'message' => 'Menu structure and item positions saved accurately.',
            'menu'    => $this->formatMenu($fresh),
        ]);
    }

    /**
     * Publish an existing menu to its assigned public website location and invalidate cache.
     */
    public function publish(Request $request, int $id): JsonResponse
    {
        $menu = NavigationMenu::findOrFail($id);

        DB::transaction(function () use ($menu) {
            if (in_array($menu->location, ['header', 'footer'], true)) {
                NavigationMenu::where('id', '!=', $menu->id)
                    ->where('location', $menu->location)
                    ->update(['location' => 'unassigned']);
            }
            $menu->update([
                'is_active'    => true,
                'is_published' => true,
                'published_at' => now(),
                'version'      => (int) $menu->version + 1,
                'updated_by'   => Auth::id(),
            ]);
        });

        Cache::forget(self::CACHE_KEY);

        StaffAccessService::recordActivity(
            Auth::user(),
            'menu.published',
            'Settings',
            NavigationMenu::class,
            $menu->id,
            null,
            ['location' => $menu->location, 'name' => $menu->name],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'message' => "Menu '{$menu->name}' published live to '{$menu->location}'.",
            'menu'    => $this->formatMenu($menu->fresh('items')),
        ]);
    }

    /**
     * Duplicate an existing menu along with its nested tree hierarchy.
     */
    public function duplicate(Request $request, int $id): JsonResponse
    {
        $source = NavigationMenu::with(['items' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')])
            ->findOrFail($id);

        $copyName = $source->name . ' (Copy)';
        $baseSlug = Str::slug($copyName) ?: 'menu-copy';
        $slug = $baseSlug;
        $i = 2;
        while (NavigationMenu::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$i}";
            $i++;
        }

        $cloned = DB::transaction(function () use ($source, $copyName, $slug) {
            $copy = NavigationMenu::create([
                'name'         => $copyName,
                'slug'         => $slug,
                'location'     => 'unassigned',
                'menu_type'    => $source->menu_type,
                'description'  => $source->description,
                'is_active'    => false,
                'is_published' => false,
                'version'      => 1,
                'created_by'   => Auth::id(),
                'updated_by'   => Auth::id(),
            ]);

            $tree = $this->buildTree($source->items);
            $cloneNodes = function (array $nodes, ?int $parentId) use (&$cloneNodes, $copy) {
                foreach ($nodes as $idx => $n) {
                    $newItem = NavigationMenuItem::create([
                        'navigation_menu_id' => $copy->id,
                        'parent_id'          => $parentId,
                        'label'              => $n['label'],
                        'url'                => $n['url'],
                        'item_type'          => $n['item_type'],
                        'reference_id'       => $n['reference_id'],
                        'reference_slug'     => $n['reference_slug'],
                        'icon'               => $n['icon'],
                        'target'             => $n['target'],
                        'css_class'          => $n['css_class'],
                        'is_visible'         => $n['is_visible'],
                        'sort_order'         => $idx,
                        'depth'              => $n['depth'],
                    ]);
                    if (!empty($n['children'])) {
                        $cloneNodes($n['children'], $newItem->id);
                    }
                }
            };
            $cloneNodes($tree, null);

            return $copy;
        });

        StaffAccessService::recordActivity(
            Auth::user(),
            'menu.duplicated',
            'Settings',
            NavigationMenu::class,
            $cloned->id,
            ['source_id' => $source->id],
            ['name' => $cloned->name],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'menu'    => $this->formatMenu($cloned->load('items')),
        ], 201);
    }

    /**
     * Safely delete a non-essential menu.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $menu = NavigationMenu::findOrFail($id);
        if ($menu->is_active && $menu->is_published && in_array($menu->location, ['header', 'footer'], true)) {
            $other = NavigationMenu::where('id', '!=', $menu->id)
                ->where('location', $menu->location)
                ->where('is_active', true)
                ->exists();
            if (!$other) {
                return response()->json([
                    'success' => false,
                    'message' => "Cannot delete the only active '{$menu->location}' menu. Reassign or unpublish it first.",
                ], 422);
            }
        }

        $name = $menu->name;
        $menu->delete();
        Cache::forget(self::CACHE_KEY);

        StaffAccessService::recordActivity(
            Auth::user(),
            'menu.deleted',
            'Settings',
            NavigationMenu::class,
            $id,
            ['name' => $name],
            null,
            'success',
            $request
        );

        return response()->json(['success' => true, 'message' => "Menu '{$name}' deleted."]);
    }

    /**
     * Cached public navigation menus endpoint for public Blade Header & Footer consumption.
     */
    public static function resolvePublicMenus(): array
    {
        return Cache::remember(self::CACHE_KEY, 600, function () {
            $menus = NavigationMenu::with(['items' => function ($q) {
                $q->where('is_visible', true)->orderBy('sort_order')->orderBy('id');
            }])
                ->where('is_active', true)
                ->where('is_published', true)
                ->get();

            $byLocation = [];
            foreach ($menus as $menu) {
                $tree = (new self())->buildTree($menu->items);
                $byLocation[$menu->location] = [
                    'id'    => $menu->id,
                    'name'  => $menu->name,
                    'slug'  => $menu->slug,
                    'items' => $tree,
                ];
            }

            return $byLocation;
        });
    }

    public function publicIndex(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'menus'   => self::resolvePublicMenus(),
        ]);
    }

    protected function validateTreeItems(array $items, int $depth): array
    {
        if ($depth > 2) {
            throw new \InvalidArgumentException('Maximum menu nesting depth is 3 levels.');
        }

        $clean = [];
        foreach ($items as $item) {
            if (!is_array($item)) {
                throw new \InvalidArgumentException('Invalid menu item node payload.');
            }
            $label = trim((string) ($item['label'] ?? ''));
            $url = trim((string) ($item['url'] ?? ''));

            if ($label === '' || mb_strlen($label) > 120) {
                throw new \InvalidArgumentException('Every menu item must have a navigation label (1-120 chars).');
            }
            if ($url === '' || mb_strlen($url) > 500) {
                throw new \InvalidArgumentException("Invalid destination URL for '{$label}'.");
            }
            if (!$this->isSafeUrl($url)) {
                throw new \InvalidArgumentException("Unsafe destination URL blocked for '{$label}'.");
            }

            $children = [];
            if (!empty($item['children']) && is_array($item['children'])) {
                $children = $this->validateTreeItems($item['children'], $depth + 1);
            }

            $clean[] = [
                'label'          => $label,
                'url'            => $url,
                'item_type'      => Str::limit((string) ($item['item_type'] ?? 'custom'), 40, ''),
                'reference_id'   => !empty($item['reference_id']) ? (int) $item['reference_id'] : null,
                'reference_slug' => !empty($item['reference_slug']) ? Str::limit((string) $item['reference_slug'], 180, '') : null,
                'icon'           => !empty($item['icon']) ? Str::limit((string) $item['icon'], 60, '') : null,
                'target'         => ($item['target'] ?? '_self') === '_blank' ? '_blank' : '_self',
                'css_class'      => !empty($item['css_class']) ? Str::limit((string) $item['css_class'], 120, '') : null,
                'is_visible'     => array_key_exists('is_visible', $item) ? (bool) $item['is_visible'] : true,
                'children'       => $children,
            ];
        }

        return $clean;
    }

    protected function isSafeUrl(string $url): bool
    {
        $lower = strtolower(preg_replace('/\s+/', '', $url));
        if (str_starts_with($lower, 'javascript:') || str_starts_with($lower, 'data:') || str_starts_with($lower, 'vbscript:')) {
            return false;
        }
        return str_starts_with($url, '/') || str_starts_with($url, '#')
            || str_starts_with($lower, 'https://') || str_starts_with($lower, 'http://');
    }

    protected function buildTree($items): array
    {
        $grouped = collect($items)->groupBy(fn ($i) => $i->parent_id ? (int) $i->parent_id : 0);

        $walk = function (int $parentId) use (&$walk, $grouped): array {
            $branch = [];
            foreach ($grouped->get($parentId, collect()) as $node) {
                $branch[] = [
                    'id'             => $node->id,
                    'parent_id'      => $node->parent_id,
                    'label'          => $node->label,
                    'url'            => $node->url,
                    'item_type'      => $node->item_type,
                    'reference_id'   => $node->reference_id,
                    'reference_slug' => $node->reference_slug,
                    'icon'           => $node->icon,
                    'target'         => $node->target ?: '_self',
                    'css_class'      => $node->css_class,
                    'is_visible'     => (bool) $node->is_visible,
                    'sort_order'     => (int) $node->sort_order,
                    'depth'          => (int) $node->depth,
                    'children'       => $walk($node->id),
                ];
            }
            return $branch;
        };

        return $walk(0);
    }

    protected function formatMenu(NavigationMenu $m): array
    {
        return [
            'id'           => $m->id,
            'name'         => $m->name,
            'slug'         => $m->slug,
            'location'     => $m->location,
            'menu_type'    => $m->menu_type,
            'description'  => $m->description,
            'is_active'    => (bool) $m->is_active,
            'is_published' => (bool) $m->is_published,
            'version'      => (int) $m->version,
            'published_at' => $m->published_at?->toISOString(),
            'updated_at'   => $m->updated_at?->toISOString(),
            'items'        => $this->buildTree($m->items),
        ];
    }

    protected function gatherAvailableItems(): array
    {
        $staticPages = [
            ['key' => 'page_home', 'label' => 'Home', 'url' => '/', 'item_type' => 'page', 'icon' => 'home', 'is_published' => true],
            ['key' => 'page_about', 'label' => 'About Us', 'url' => '/about', 'item_type' => 'page', 'icon' => 'info', 'is_published' => true],
            ['key' => 'page_deals', 'label' => 'Deals', 'url' => '/dashboard/deals', 'item_type' => 'page', 'icon' => 'deals', 'is_published' => true],
            ['key' => 'page_calc', 'label' => 'Charge Calculator', 'url' => '/charge-calculator', 'item_type' => 'page', 'icon' => 'calculator', 'is_published' => true],
            ['key' => 'page_faq', 'label' => 'Knowledge Base & FAQ', 'url' => '/faq', 'item_type' => 'page', 'icon' => 'book', 'is_published' => true],
            ['key' => 'page_blog', 'label' => 'Blog', 'url' => '/blog', 'item_type' => 'page', 'icon' => 'file', 'is_published' => true],
            ['key' => 'page_teams', 'label' => 'Our Partners', 'url' => '/our-teams', 'item_type' => 'page', 'icon' => 'users', 'is_published' => true],
            ['key' => 'page_gallery', 'label' => 'Gallery', 'url' => '/gallery', 'item_type' => 'page', 'icon' => 'image', 'is_published' => true],
            ['key' => 'page_contact', 'label' => 'Contact Us', 'url' => '/contact', 'item_type' => 'page', 'icon' => 'mail', 'is_published' => true],
            ['key' => 'page_privacy', 'label' => 'Privacy Policy', 'url' => '/privacy-policy', 'item_type' => 'page', 'icon' => 'shield', 'is_published' => true],
            ['key' => 'page_terms', 'label' => 'Terms & Conditions', 'url' => '/terms-and-conditions', 'item_type' => 'page', 'icon' => 'file', 'is_published' => true],
            ['key' => 'page_cookies', 'label' => 'Cookie Policies', 'url' => '/cookies', 'item_type' => 'page', 'icon' => 'file', 'is_published' => true],
            ['key' => 'page_docs', 'label' => 'Trade Licenses', 'url' => '/documents', 'item_type' => 'page', 'icon' => 'file', 'is_published' => true],
        ];

        $cmsPages = CmsPage::orderBy('title')->get(['id', 'title', 'slug', 'status'])->map(fn ($p) => [
            'key'          => 'cms_' . $p->id,
            'reference_id' => $p->id,
            'reference_slug' => $p->slug,
            'label'        => $p->title,
            'url'          => '/pages/' . $p->slug,
            'item_type'    => 'page',
            'icon'         => 'file',
            'is_published' => strtolower((string) $p->status) === 'published',
        ])->values()->all();

        $posts = BlogPost::where('status', 'published')
            ->orderByDesc('published_at')
            ->limit(40)
            ->get(['id', 'title', 'slug', 'category'])
            ->map(fn ($b) => [
                'key'            => 'post_' . $b->id,
                'reference_id'   => $b->id,
                'reference_slug' => $b->slug,
                'label'          => $b->title,
                'url'            => '/blog/' . $b->slug,
                'item_type'      => 'post',
                'icon'           => 'book',
                'is_published'   => true,
            ])->values()->all();

        $dealCats = Category::where('is_active', true)->orderBy('name')->get(['id', 'name', 'slug'])->map(fn ($c) => [
            'key'            => 'dcat_' . $c->id,
            'reference_id'   => $c->id,
            'reference_slug' => $c->slug,
            'label'          => $c->name . ' (Deal Category)',
            'url'            => '/dashboard/create-deal?category=' . $c->slug,
            'item_type'      => 'deal_category',
            'icon'           => 'tag',
            'is_published'   => true,
        ])->values()->all();

        $kbCats = KbCategory::where('is_active', true)->orderBy('name')->get(['id', 'name', 'slug'])->map(fn ($k) => [
            'key'            => 'kbcat_' . $k->id,
            'reference_id'   => $k->id,
            'reference_slug' => $k->slug,
            'label'          => $k->name . ' (Help Category)',
            'url'            => '/faq?category=' . $k->slug,
            'item_type'      => 'blog_category',
            'icon'           => 'folder',
            'is_published'   => true,
        ])->values()->all();

        return [
            'pages'      => array_merge($staticPages, $cmsPages),
            'posts'      => $posts,
            'categories' => array_merge($dealCats, $kbCats),
        ];
    }
}
