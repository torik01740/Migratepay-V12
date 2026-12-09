<?php

namespace App\Http\Controllers;

use App\Models\BlogPost;
use App\Models\Category;
use App\Models\CmsPage;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\View\View;

class CmsBlogController extends Controller
{
    /**
     * Public: Retrieve CMS Page by slug.
     */
    public function publicCms(string $slug): JsonResponse
    {
        $page = CmsPage::where('slug', $slug)->where('status', 'published')->firstOrFail();
        return response()->json(['success' => true, 'page' => $page]);
    }

    /**
     * Public: List published blog posts cleanly (auto-publishing due scheduled items).
     */
    public function publicBlogIndex(Request $request): JsonResponse
    {
        $this->promoteDueScheduledPosts();

        $query = BlogPost::with('author:id,name,username,display_name')
            ->published()
            ->orderByDesc('is_featured')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');

        if ($category = trim((string) $request->query('category', ''))) {
            if (strtolower($category) !== 'all') {
                $query->where('category', $category);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('title', 'like', $like)
                    ->orWhere('excerpt', 'like', $like);
            });
        }

        $posts = $query->paginate(min(24, max(5, (int) $request->query('per_page', 10))));

        return response()->json([
            'success' => true,
            'posts'   => $posts,
        ]);
    }

    /**
     * Public: Show single published blog post & record authentic view count.
     */
    public function publicBlogShow(string $slug): JsonResponse
    {
        $this->promoteDueScheduledPosts();

        $post = BlogPost::with('author:id,name,username,display_name')
            ->published()
            ->where('slug', $slug)
            ->firstOrFail();

        $post->increment('views_count');

        return response()->json([
            'success' => true,
            'post'    => $post->fresh('author:id,name,username,display_name'),
        ]);
    }

    /**
     * Public SEO Blade Article View (/blog/{slug}), supporting staff preview for drafts/pending review.
     */
    public function publicBlogPage(Request $request, string $slug): View
    {
        $this->promoteDueScheduledPosts();

        $canPreview = $request->boolean('preview') && Auth::check() && Auth::user()->isStaff();

        $query = BlogPost::with('author:id,name,username,display_name')->where('slug', $slug);
        if (!$canPreview) {
            $query->published();
        }

        $post = $query->firstOrFail();

        if (!$canPreview && $post->status === 'published') {
            $post->increment('views_count');
        }

        return view('pages.blog-show', [
            'post'      => $post->fresh('author:id,name,username,display_name'),
            'isPreview' => $canPreview,
        ]);
    }

    /**
     * Admin: List CMS pages.
     */
    public function adminCmsIndex(): JsonResponse
    {
        $pages = CmsPage::latest()->get();
        return response()->json(['success' => true, 'pages' => $pages]);
    }

    public function adminCmsStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title'        => 'required|string|max:255',
            'slug'         => 'nullable|string|max:255|unique:cms_pages,slug',
            'content'      => 'required|string',
            'is_published' => 'nullable|boolean',
        ]);

        $page = CmsPage::create([
            'title'   => $validated['title'],
            'slug'    => $validated['slug'] ?? Str::slug($validated['title']),
            'content' => $this->sanitizeHtml($validated['content']),
            'status'  => ($validated['is_published'] ?? true) ? 'published' : 'draft',
        ]);

        return response()->json(['success' => true, 'message' => 'CMS page created.', 'page' => $page], 201);
    }

    public function adminCmsUpdate(Request $request, int $id): JsonResponse
    {
        $page = CmsPage::findOrFail($id);
        $validated = $request->validate([
            'title'        => 'required|string|max:255',
            'slug'         => 'nullable|string|max:255|unique:cms_pages,slug,' . $id,
            'content'      => 'required|string',
            'is_published' => 'nullable|boolean',
        ]);

        $page->update([
            'title'   => $validated['title'],
            'slug'    => $validated['slug'] ?? Str::slug($validated['title']),
            'content' => $this->sanitizeHtml($validated['content']),
            'status'  => isset($validated['is_published']) ? ($validated['is_published'] ? 'published' : 'draft') : $page->status,
        ]);

        return response()->json(['success' => true, 'message' => 'CMS page updated.', 'page' => $page]);
    }

    public function adminCmsDestroy(int $id): JsonResponse
    {
        $page = CmsPage::findOrFail($id);
        $page->delete();
        return response()->json(['success' => true, 'message' => 'CMS page deleted.']);
    }

    /**
     * Admin: Paginated, multi-filterable Blog Management listing with accurate post counts.
     */
    public function adminBlogIndex(Request $request): JsonResponse
    {
        $this->promoteDueScheduledPosts();

        $query = BlogPost::with('author:id,name,username,display_name,email');

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('title', 'like', $like)
                    ->orWhere('slug', 'like', $like)
                    ->orWhere('excerpt', 'like', $like)
                    ->orWhere('content', 'like', $like)
                    ->orWhere('focus_keyword', 'like', $like);
            });
        }

        if ($category = trim((string) $request->query('category', 'all'))) {
            if ($category !== 'all') {
                $query->where('category', $category);
            }
        }

        if ($status = trim((string) $request->query('status', 'all'))) {
            if ($status !== 'all') {
                $query->where('status', strtolower($status));
            }
        }

        if ($authorId = $request->query('author_id')) {
            if ($authorId !== 'all') {
                $query->where('author_id', (int) $authorId);
            }
        }

        if ($tag = trim((string) $request->query('tag', ''))) {
            $query->whereJsonContains('tags', $tag);
        }

        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $sort = (string) $request->query('sort', 'latest');
        match ($sort) {
            'oldest'    => $query->orderBy('created_at', 'asc'),
            'updated'   => $query->orderBy('updated_at', 'desc'),
            'title_asc' => $query->orderBy('title', 'asc'),
            'views'     => $query->orderBy('views_count', 'desc'),
            default     => $query->orderBy('created_at', 'desc'),
        };

        $perPage = min(50, max(6, (int) $request->query('per_page', 10)));
        $paginated = $query->paginate($perPage);

        $categories = BlogPost::whereNotNull('category')->where('category', '!=', '')->distinct()->pluck('category')
            ->concat(Category::pluck('name'))
            ->unique()
            ->sort()
            ->values();

        $authors = User::whereIn('id', BlogPost::whereNotNull('author_id')->distinct()->pluck('author_id'))
            ->get(['id', 'name', 'display_name', 'username']);

        return response()->json([
            'success'    => true,
            'posts'      => $paginated->items(),
            'pagination' => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
                'from'         => $paginated->firstItem() ?? 0,
                'to'           => $paginated->lastItem() ?? 0,
            ],
            'stats' => [
                'total'          => BlogPost::count(),
                'published'      => BlogPost::where('status', 'published')->count(),
                'draft'          => BlogPost::where('status', 'draft')->count(),
                'pending_review' => BlogPost::where('status', 'pending_review')->count(),
                'scheduled'      => BlogPost::where('status', 'scheduled')->count(),
                'archived'       => BlogPost::where('status', 'archived')->count(),
            ],
            'categories' => $categories,
            'authors'    => $authors,
            'can_delete' => Auth::user()?->hasRole('admin', 'co-admin') ?? false,
        ]);
    }

    /**
     * Admin: Fetch single post with full fields for Editor / Preview.
     */
    public function adminBlogShow(int $id): JsonResponse
    {
        $post = BlogPost::with('author:id,name,username,display_name')->findOrFail($id);
        return response()->json(['success' => true, 'post' => $post]);
    }

    /**
     * Admin: Store new blog post cleanly with sanitization & SEO metadata.
     */
    public function adminBlogStore(Request $request): JsonResponse
    {
        $data = $this->validateAndNormalizeBlogInput($request);
        $data['author_id'] = $data['author_id'] ?: Auth::id();

        $post = BlogPost::create($data);

        AuditLogService::log('blog.created', "Created blog post '{$post->title}' ({$post->status})", 'BlogPost', $post->id);

        return response()->json([
            'success' => true,
            'message' => 'Blog post saved successfully.',
            'post'    => $post->fresh('author:id,name,username,display_name'),
        ], 201);
    }

    /**
     * Admin: Update blog post cleanly without overwriting intentional slug or newer state.
     */
    public function adminBlogUpdate(Request $request, int $id): JsonResponse
    {
        $post = BlogPost::findOrFail($id);
        $data = $this->validateAndNormalizeBlogInput($request, $post);

        $post->update($data);

        AuditLogService::log('blog.updated', "Updated blog post '{$post->title}' ({$post->status})", 'BlogPost', $post->id);

        return response()->json([
            'success' => true,
            'message' => 'Blog post updated.',
            'post'    => $post->fresh('author:id,name,username,display_name'),
        ]);
    }

    /**
     * Admin: Duplicate blog post into a fresh unpublished draft (without copying publication dates or views).
     */
    public function adminBlogDuplicate(int $id): JsonResponse
    {
        $source = BlogPost::findOrFail($id);
        $baseSlug = Str::slug($source->slug . '-copy', '-');
        $slug = $this->ensureUniqueSlug($baseSlug);

        $copy = BlogPost::create([
            'title'              => $source->title . ' (Copy)',
            'slug'               => $slug,
            'excerpt'            => $source->excerpt,
            'content'            => $source->content,
            'category'           => $source->category,
            'tags'               => $source->tags,
            'featured_image'     => $source->featured_image,
            'featured_image_alt' => $source->featured_image_alt,
            'status'             => 'draft',
            'meta_title'         => null,
            'meta_description'   => null,
            'canonical_url'      => null,
            'focus_keyword'      => $source->focus_keyword,
            'robots_index'       => false,
            'robots_follow'      => true,
            'og_title'           => null,
            'og_description'     => null,
            'og_image'           => $source->featured_image,
            'allow_comments'     => $source->allow_comments,
            'is_featured'        => false,
            'views_count'        => 0,
            'published_at'       => null,
            'scheduled_at'       => null,
            'author_id'          => Auth::id() ?: $source->author_id,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Duplicated as draft.',
            'post'    => $copy->fresh('author:id,name,username,display_name'),
        ], 201);
    }

    /**
     * Admin: Bulk publish, draft, archive, categorize, or delete blog posts.
     */
    public function adminBlogBulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action'   => 'required|in:publish,draft,pending_review,archive,delete,category',
            'ids'      => 'required|array|min:1',
            'ids.*'    => 'integer|exists:blog_posts,id',
            'category' => 'nullable|string|max:100',
        ]);

        $action = $validated['action'];
        if ($action === 'delete' && !(Auth::user()?->hasRole('admin', 'co-admin') ?? false)) {
            return response()->json(['success' => false, 'message' => 'Insufficient permissions for bulk deletion.'], 403);
        }

        $query = BlogPost::whereIn('id', $validated['ids']);

        match ($action) {
            'publish'        => $query->update(['status' => 'published', 'published_at' => now(), 'scheduled_at' => null]),
            'draft'          => $query->update(['status' => 'draft', 'scheduled_at' => null]),
            'pending_review' => $query->update(['status' => 'pending_review', 'scheduled_at' => null]),
            'archive'        => $query->update(['status' => 'archived']),
            'category'       => $query->update(['category' => trim((string) ($validated['category'] ?? 'General'))]),
            'delete'         => $query->delete(),
        };

        AuditLogService::log('blog.bulk', "Bulk action '{$action}' on " . count($validated['ids']) . ' posts', 'BlogPost');

        return response()->json([
            'success' => true,
            'message' => 'Bulk operation completed.',
        ]);
    }

    /**
     * Admin: Delete single blog post.
     */
    public function adminBlogDestroy(int $id): JsonResponse
    {
        if (!(Auth::user()?->hasRole('admin', 'co-admin') ?? false)) {
            return response()->json(['success' => false, 'message' => 'Insufficient permissions to delete articles.'], 403);
        }

        $post = BlogPost::findOrFail($id);
        $title = $post->title;
        $post->delete();

        AuditLogService::log('blog.deleted', "Deleted blog post #{$id} ('{$title}')", 'BlogPost', $id);

        return response()->json(['success' => true, 'message' => 'Blog post deleted.']);
    }

    protected function validateAndNormalizeBlogInput(Request $request, ?BlogPost $existing = null): array
    {
        $ignoreId = $existing ? $existing->id : 'NULL';
        $validated = $request->validate([
            'title'              => 'required|string|max:255',
            'slug'               => "nullable|string|max:150|unique:blog_posts,slug,{$ignoreId}",
            'excerpt'            => 'nullable|string|max:1000',
            'summary'            => 'nullable|string|max:1000',
            'content'            => 'required|string',
            'category'           => 'nullable|string|max:100',
            'tags'               => 'nullable|array|max:20',
            'tags.*'             => 'string|max:50',
            'featured_image'     => 'nullable|string|max:500',
            'image_url'          => 'nullable|string|max:500',
            'featured_image_alt' => 'nullable|string|max:255',
            'status'             => 'nullable|in:published,draft,pending_review,scheduled,archived',
            'is_published'       => 'nullable|boolean',
            'meta_title'         => 'nullable|string|max:255',
            'meta_description'   => 'nullable|string|max:500',
            'canonical_url'      => 'nullable|url|max:500',
            'focus_keyword'      => 'nullable|string|max:120',
            'robots_index'       => 'nullable|boolean',
            'robots_follow'      => 'nullable|boolean',
            'og_title'           => 'nullable|string|max:255',
            'og_description'     => 'nullable|string|max:500',
            'og_image'           => 'nullable|string|max:500',
            'allow_comments'     => 'nullable|boolean',
            'is_featured'        => 'nullable|boolean',
            'published_at'       => 'nullable|date',
            'scheduled_at'       => 'nullable|date',
            'author_id'          => 'nullable|integer|exists:users,id',
        ]);

        $rawSlug = trim((string) ($validated['slug'] ?? ''));
        $slug = $rawSlug !== '' ? Str::slug($rawSlug, '-') : Str::slug($validated['title'], '-');
        if ($slug === '') {
            $slug = 'post-' . time();
        }
        $slug = $this->ensureUniqueSlug($slug, $existing?->id);

        $status = $validated['status'] ?? null;
        if (!$status && array_key_exists('is_published', $validated)) {
            $status = $validated['is_published'] ? 'published' : 'draft';
        }
        $status = $status ?: ($existing?->status ?? 'draft');

        $scheduledAt = !empty($validated['scheduled_at']) ? $validated['scheduled_at'] : null;
        $publishedAt = !empty($validated['published_at']) ? $validated['published_at'] : null;

        if ($status === 'scheduled' && $scheduledAt) {
            $publishedAt = $scheduledAt;
        } elseif ($status === 'published' && !$publishedAt) {
            $publishedAt = $existing?->published_at ?? now();
        }

        $excerpt = $validated['excerpt'] ?? $validated['summary'] ?? $existing?->excerpt;
        $featuredImage = $validated['featured_image'] ?? $validated['image_url'] ?? $existing?->featured_image;

        return [
            'title'              => trim($validated['title']),
            'slug'               => $slug,
            'excerpt'            => $excerpt ? trim((string) $excerpt) : null,
            'content'            => $this->sanitizeHtml($validated['content']),
            'category'           => !empty($validated['category']) ? trim($validated['category']) : ($existing?->category ?? 'General'),
            'tags'               => isset($validated['tags']) ? array_values(array_unique(array_filter(array_map('trim', $validated['tags'])))) : ($existing?->tags ?? []),
            'featured_image'     => $featuredImage ?: null,
            'featured_image_alt' => array_key_exists('featured_image_alt', $validated) ? ($validated['featured_image_alt'] ?: null) : $existing?->featured_image_alt,
            'status'             => $status,
            'meta_title'         => array_key_exists('meta_title', $validated) ? ($validated['meta_title'] ?: null) : $existing?->meta_title,
            'meta_description'   => array_key_exists('meta_description', $validated) ? ($validated['meta_description'] ?: null) : $existing?->meta_description,
            'canonical_url'      => array_key_exists('canonical_url', $validated) ? ($validated['canonical_url'] ?: null) : $existing?->canonical_url,
            'focus_keyword'      => array_key_exists('focus_keyword', $validated) ? ($validated['focus_keyword'] ?: null) : $existing?->focus_keyword,
            'robots_index'       => array_key_exists('robots_index', $validated) ? (bool) $validated['robots_index'] : ($existing?->robots_index ?? true),
            'robots_follow'      => array_key_exists('robots_follow', $validated) ? (bool) $validated['robots_follow'] : ($existing?->robots_follow ?? true),
            'og_title'           => array_key_exists('og_title', $validated) ? ($validated['og_title'] ?: null) : $existing?->og_title,
            'og_description'     => array_key_exists('og_description', $validated) ? ($validated['og_description'] ?: null) : $existing?->og_description,
            'og_image'           => array_key_exists('og_image', $validated) ? ($validated['og_image'] ?: null) : $existing?->og_image,
            'allow_comments'     => array_key_exists('allow_comments', $validated) ? (bool) $validated['allow_comments'] : ($existing?->allow_comments ?? true),
            'is_featured'        => array_key_exists('is_featured', $validated) ? (bool) $validated['is_featured'] : ($existing?->is_featured ?? false),
            'published_at'       => $publishedAt,
            'scheduled_at'       => $status === 'scheduled' ? $scheduledAt : null,
            'author_id'          => $validated['author_id'] ?? $existing?->author_id,
        ];
    }

    protected function ensureUniqueSlug(string $slug, ?int $ignoreId = null): string
    {
        $candidate = $slug;
        $counter = 2;
        while (
            BlogPost::where('slug', $candidate)
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $candidate = "{$slug}-{$counter}";
            $counter++;
        }
        return $candidate;
    }

    protected function promoteDueScheduledPosts(): void
    {
        BlogPost::where('status', 'scheduled')
            ->whereNotNull('scheduled_at')
            ->where('scheduled_at', '<=', now())
            ->update([
                'status'       => 'published',
                'published_at' => now(),
            ]);
    }

    /**
     * Sanitize rich HTML content safely: strips scripts, inline event handlers, and unsafe URIs.
     */
    protected function sanitizeHtml(string $html): string
    {
        $clean = preg_replace('/<(script|style|object|embed|form|input|textarea|button)\b[^>]*>.*?<\/\1>/is', '', $html);
        $clean = preg_replace('/<(script|style|object|embed|meta|link)\b[^>]*\/?>/is', '', (string) $clean);
        $clean = preg_replace('/\son\w+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/is', '', (string) $clean);
        $clean = preg_replace('/(href|src)\s*=\s*(["\'])\s*(?:javascript|vbscript|data:text\/html)[^"\']*\2/is', '$1="#"', (string) $clean);
        return trim((string) $clean);
    }
}
