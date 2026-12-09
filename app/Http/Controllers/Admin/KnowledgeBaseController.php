<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AiKnowledgeBase;
use App\Models\KbArticleFeedback;
use App\Models\KbCategory;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

class KnowledgeBaseController extends Controller
{
    /**
     * Admin: List all Knowledge Base articles + categories + authentic analytics.
     */
    public function index(Request $request): JsonResponse
    {
        $categories = KbCategory::withCount('articles')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $query = AiKnowledgeBase::with(['kbCategory:id,name,slug,icon', 'creator:id,name,display_name', 'updater:id,name,display_name']);

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('question', 'like', $like)
                    ->orWhere('excerpt', 'like', $like)
                    ->orWhere('answer', 'like', $like)
                    ->orWhere('keywords', 'like', $like)
                    ->orWhere('category', 'like', $like);
            });
        }

        if ($cat = trim((string) ($request->query('category_id') ?: $request->query('category', 'all')))) {
            if ($cat !== 'all') {
                if (is_numeric($cat)) {
                    $query->where('kb_category_id', (int) $cat);
                } else {
                    $query->where('category', $cat);
                }
            }
        }

        if ($status = trim((string) $request->query('status', 'all'))) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        $articles = $query->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('created_at')
            ->get();

        $totalHelpful = (int) AiKnowledgeBase::sum('helpful_count');
        $totalNotHelpful = (int) AiKnowledgeBase::sum('not_helpful_count');
        $totalFeedback = $totalHelpful + $totalNotHelpful;

        return response()->json([
            'success'    => true,
            'articles'   => $articles,
            'categories' => $categories,
            'stats'      => [
                'total'        => AiKnowledgeBase::count(),
                'published'    => AiKnowledgeBase::where('status', 'Active')->count(),
                'draft'        => AiKnowledgeBase::where('status', 'Draft')->count(),
                'inactive'     => AiKnowledgeBase::where('status', 'Inactive')->count(),
                'featured'     => AiKnowledgeBase::where('is_featured', true)->count(),
                'total_views'  => (int) AiKnowledgeBase::sum('views_count'),
                'helpful_rate' => $totalFeedback > 0 ? round(($totalHelpful / $totalFeedback) * 100, 1) : 100,
            ],
        ]);
    }

    /**
     * Admin: Create a new Knowledge Base article.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'question'       => 'required|string|max:255',
            'slug'           => 'nullable|string|max:180|unique:ai_knowledge_bases,slug',
            'answer'         => 'required|string',
            'excerpt'        => 'nullable|string|max:600',
            'summary'        => 'nullable|string|max:600',
            'featured_image' => 'nullable|string|max:500',
            'kb_category_id' => 'nullable|integer|exists:kb_categories,id',
            'category'       => 'nullable|string|max:100',
            'keywords'       => 'nullable|string|max:255',
            'status'         => 'required|in:Active,Draft,Inactive',
            'is_featured'    => 'nullable|boolean',
            'sort_order'     => 'nullable|integer|min:0|max:9999',
        ]);

        [$catId, $catName] = $this->resolveCategory($validated['kb_category_id'] ?? null, $validated['category'] ?? null);
        $slug = $this->ensureUniqueSlug(trim((string) ($validated['slug'] ?? '')) ?: $validated['question']);
        $excerptInput = $validated['excerpt'] ?? $validated['summary'] ?? null;

        $kb = AiKnowledgeBase::create([
            'slug'           => $slug,
            'question'       => trim($validated['question']),
            'answer'         => $this->sanitizeHtml($validated['answer']),
            'excerpt'        => !empty($excerptInput) ? trim((string) $excerptInput) : Str::limit(trim(strip_tags($validated['answer'])), 180),
            'featured_image' => $validated['featured_image'] ?? null,
            'kb_category_id' => $catId,
            'category'       => $catName,
            'keywords'       => $validated['keywords'] ?? null,
            'status'         => $validated['status'],
            'is_featured'    => (bool) ($validated['is_featured'] ?? false),
            'sort_order'     => (int) ($validated['sort_order'] ?? 0),
            'created_by'     => Auth::id(),
            'updated_by'     => Auth::id(),
        ]);

        AuditLogService::log('kb.article_created', "Created KB article '{$kb->question}'", 'AiKnowledgeBase', $kb->id);
        $loaded = $kb->load('kbCategory:id,name,slug,icon');

        return response()->json([
            'success' => true,
            'article' => $loaded,
            'data'    => $loaded,
        ], 201);
    }

    /**
     * Admin: Update Knowledge Base article.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $kb = AiKnowledgeBase::findOrFail($id);

        $validated = $request->validate([
            'question'       => 'required|string|max:255',
            'slug'           => 'nullable|string|max:180|unique:ai_knowledge_bases,slug,' . $id,
            'answer'         => 'required|string',
            'excerpt'        => 'nullable|string|max:600',
            'summary'        => 'nullable|string|max:600',
            'featured_image' => 'nullable|string|max:500',
            'kb_category_id' => 'nullable|integer|exists:kb_categories,id',
            'category'       => 'nullable|string|max:100',
            'keywords'       => 'nullable|string|max:255',
            'status'         => 'required|in:Active,Draft,Inactive',
            'is_featured'    => 'nullable|boolean',
            'sort_order'     => 'nullable|integer|min:0|max:9999',
        ]);

        [$catId, $catName] = $this->resolveCategory($validated['kb_category_id'] ?? $kb->kb_category_id, $validated['category'] ?? $kb->category);
        $slug = !empty($validated['slug'])
            ? $this->ensureUniqueSlug($validated['slug'], $id)
            : ($kb->slug ?: $this->ensureUniqueSlug($validated['question'], $id));
        $hasExcerpt = array_key_exists('excerpt', $validated) || array_key_exists('summary', $validated);
        $excerptVal = $validated['excerpt'] ?? $validated['summary'] ?? null;

        $kb->update([
            'slug'           => $slug,
            'question'       => trim($validated['question']),
            'answer'         => $this->sanitizeHtml($validated['answer']),
            'excerpt'        => $hasExcerpt && $excerptVal !== null
                ? trim((string) $excerptVal)
                : ($kb->excerpt ?: Str::limit(trim(strip_tags($validated['answer'])), 180)),
            'featured_image' => $validated['featured_image'] ?? $kb->featured_image,
            'kb_category_id' => $catId,
            'category'       => $catName,
            'keywords'       => $validated['keywords'] ?? null,
            'status'         => $validated['status'],
            'is_featured'    => array_key_exists('is_featured', $validated) ? (bool) $validated['is_featured'] : $kb->is_featured,
            'sort_order'     => array_key_exists('sort_order', $validated) ? (int) $validated['sort_order'] : $kb->sort_order,
            'updated_by'     => Auth::id(),
        ]);

        AuditLogService::log('kb.article_updated', "Updated KB article '{$kb->question}'", 'AiKnowledgeBase', $kb->id);
        $fresh = $kb->fresh(['kbCategory:id,name,slug,icon', 'creator:id,name,display_name', 'updater:id,name,display_name']);

        return response()->json([
            'success' => true,
            'article' => $fresh,
            'data'    => $fresh,
        ]);
    }

    /**
     * Admin: Delete KB article.
     */
    public function destroy(int $id): JsonResponse
    {
        $kb = AiKnowledgeBase::findOrFail($id);
        $title = $kb->question;
        $kb->delete();
        AuditLogService::log('kb.article_deleted', "Deleted KB article '{$title}'", 'AiKnowledgeBase', $id);
        return response()->json(['success' => true]);
    }

    /**
     * Admin: Create Knowledge Base category.
     */
    public function storeCategory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:kb_categories,name',
            'icon'        => 'nullable|string|max:60',
            'description' => 'nullable|string|max:500',
            'sort_order'  => 'nullable|integer|min:0|max:999',
            'is_active'   => 'nullable|boolean',
        ]);

        $baseSlug = Str::slug($validated['name']) ?: 'category';
        $slug = $baseSlug;
        $i = 2;
        while (KbCategory::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$i}";
            $i++;
        }

        $cat = KbCategory::create([
            'name'        => trim($validated['name']),
            'slug'        => $slug,
            'icon'        => $validated['icon'] ?? 'file',
            'description' => $validated['description'] ?? null,
            'sort_order'  => (int) ($validated['sort_order'] ?? 0),
            'is_active'   => $validated['is_active'] ?? true,
        ]);

        return response()->json(['success' => true, 'category' => $cat], 201);
    }

    /**
     * Admin: Update Knowledge Base category (syncing category string cleanly across existing articles).
     */
    public function updateCategory(Request $request, int $id): JsonResponse
    {
        $cat = KbCategory::findOrFail($id);
        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:kb_categories,name,' . $id,
            'icon'        => 'nullable|string|max:60',
            'description' => 'nullable|string|max:500',
            'sort_order'  => 'nullable|integer|min:0|max:999',
            'is_active'   => 'nullable|boolean',
        ]);

        $oldName = $cat->name;
        $cat->update([
            'name'        => trim($validated['name']),
            'icon'        => $validated['icon'] ?? $cat->icon,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $cat->description,
            'sort_order'  => array_key_exists('sort_order', $validated) ? (int) $validated['sort_order'] : $cat->sort_order,
            'is_active'   => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $cat->is_active,
        ]);

        if ($oldName !== $cat->name) {
            AiKnowledgeBase::where('kb_category_id', $cat->id)->update(['category' => $cat->name]);
        }

        return response()->json(['success' => true, 'category' => $cat]);
    }

    /**
     * Admin: Safely delete category (requires reassignment if articles remain attached).
     */
    public function destroyCategory(Request $request, int $id): JsonResponse
    {
        $cat = KbCategory::findOrFail($id);
        $attachedCount = AiKnowledgeBase::where('kb_category_id', $cat->id)->count();

        if ($attachedCount > 0) {
            $reassignId = $request->input('reassign_to');
            if (!$reassignId || (int) $reassignId === $cat->id) {
                return response()->json([
                    'success'        => false,
                    'message'        => "Cannot delete '{$cat->name}' because {$attachedCount} article(s) are assigned to it. Select a target category to reassign first.",
                    'attached_count' => $attachedCount,
                ], 422);
            }
            $target = KbCategory::findOrFail((int) $reassignId);
            AiKnowledgeBase::where('kb_category_id', $cat->id)->update([
                'kb_category_id' => $target->id,
                'category'       => $target->name,
            ]);
        }

        $cat->delete();
        return response()->json(['success' => true]);
    }

    /**
     * Public / User Panel: Browse published KB categories & Active articles.
     */
    public function publicIndex(Request $request): JsonResponse
    {
        $categories = KbCategory::where('is_active', true)
            ->withCount(['articles' => fn ($q) => $q->where('status', 'Active')])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $query = AiKnowledgeBase::where('status', 'Active')
            ->with('kbCategory:id,name,slug,icon');

        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('question', 'like', $like)
                    ->orWhere('excerpt', 'like', $like)
                    ->orWhere('answer', 'like', $like)
                    ->orWhere('keywords', 'like', $like)
                    ->orWhere('category', 'like', $like);
            });
        }

        if ($cat = trim((string) ($request->query('category_id') ?: $request->query('category', 'all')))) {
            if ($cat !== 'all') {
                if (is_numeric($cat)) {
                    $query->where('kb_category_id', (int) $cat);
                } else {
                    $query->where('category', $cat);
                }
            }
        }

        $articles = $query->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('views_count')
            ->get();

        if ($search !== '' && $articles->isNotEmpty()) {
            AiKnowledgeBase::whereIn('id', $articles->pluck('id'))->increment('search_hits');
        }

        return response()->json([
            'success'    => true,
            'categories' => $categories,
            'articles'   => $articles,
        ]);
    }

    /**
     * Public / User Panel: Open a published KB article, record view & return related guides.
     */
    public function publicShow(string $slugOrId): JsonResponse
    {
        $query = AiKnowledgeBase::where('status', 'Active')->with('kbCategory:id,name,slug,icon');
        if (is_numeric($slugOrId)) {
            $article = $query->findOrFail((int) $slugOrId);
        } else {
            $article = $query->where('slug', $slugOrId)->firstOrFail();
        }

        $article->increment('views_count');

        $related = AiKnowledgeBase::where('status', 'Active')
            ->where('id', '!=', $article->id)
            ->when($article->kb_category_id, fn ($q) => $q->where('kb_category_id', $article->kb_category_id))
            ->orderByDesc('is_featured')
            ->limit(3)
            ->get(['id', 'slug', 'question', 'excerpt', 'category', 'views_count']);

        return response()->json([
            'success' => true,
            'article' => $article->fresh('kbCategory:id,name,slug,icon'),
            'related' => $related,
        ]);
    }

    /**
     * Public / User Panel: Submit Helpful / Not-Helpful feedback without duplicate votes.
     */
    public function publicFeedback(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'is_helpful'  => 'required|boolean',
            'voter_token' => 'nullable|string|max:100',
        ]);

        $article = AiKnowledgeBase::where('status', 'Active')->findOrFail($id);
        $userId = Auth::id();
        $token = $validated['voter_token'] ?? ($request->ip() ? hash('sha256', $request->ip()) : null);

        $existing = KbArticleFeedback::where('article_id', $article->id)
            ->when($userId, fn ($q) => $q->where('user_id', $userId))
            ->when(!$userId && $token, fn ($q) => $q->whereNull('user_id')->where('voter_token', $token))
            ->first();

        if ($existing) {
            if ((bool) $existing->is_helpful !== (bool) $validated['is_helpful']) {
                $existing->update(['is_helpful' => (bool) $validated['is_helpful']]);
            }
        } else {
            KbArticleFeedback::create([
                'article_id'  => $article->id,
                'user_id'     => $userId,
                'voter_token' => $token,
                'is_helpful'  => (bool) $validated['is_helpful'],
            ]);
        }

        $helpful = KbArticleFeedback::where('article_id', $article->id)->where('is_helpful', true)->count();
        $notHelpful = KbArticleFeedback::where('article_id', $article->id)->where('is_helpful', false)->count();
        $article->update([
            'helpful_count'     => $helpful,
            'not_helpful_count' => $notHelpful,
        ]);

        return response()->json([
            'success'           => true,
            'helpful_count'     => $helpful,
            'not_helpful_count' => $notHelpful,
        ]);
    }

    protected function resolveCategory(?int $catId, ?string $catName): array
    {
        if ($catId) {
            $found = KbCategory::find($catId);
            if ($found) {
                return [$found->id, $found->name];
            }
        }
        $cleanName = trim((string) ($catName ?: 'Others'));
        $found = KbCategory::where('name', $cleanName)->first();
        if ($found) {
            return [$found->id, $found->name];
        }
        return [null, $cleanName];
    }

    protected function ensureUniqueSlug(string $raw, ?int $ignoreId = null): string
    {
        $base = Str::slug(Str::limit($raw, 120, '')) ?: 'article';
        $candidate = $base;
        $counter = 2;
        while (
            AiKnowledgeBase::where('slug', $candidate)
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $candidate = "{$base}-{$counter}";
            $counter++;
        }
        return $candidate;
    }

    protected function sanitizeHtml(string $html): string
    {
        $clean = preg_replace('/<(script|style|object|embed|form|input|textarea|button)\b[^>]*>.*?<\/\1>/is', '', $html);
        $clean = preg_replace('/<(script|style|object|embed|meta|link)\b[^>]*\/?>/is', '', (string) $clean);
        $clean = preg_replace('/\son\w+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/is', '', (string) $clean);
        $clean = preg_replace('/(href|src)\s*=\s*(["\'])\s*(?:javascript|vbscript|data:text\/html)[^"\']*\2/is', '$1="#"', (string) $clean);
        return trim((string) $clean);
    }
}
