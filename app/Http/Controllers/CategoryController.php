<?php

namespace App\Http\Controllers;

use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CategoryController extends Controller
{
    /**
     * List categories with real deal usage counts, optional filtering/sorting, and real KPI summary.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Category::query()->withCount('deals');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        $status = strtolower((string) $request->query('status', ''));
        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        $sort = (string) $request->query('sort', '');
        switch ($sort) {
            case 'newest':
                $query->orderBy('created_at', 'desc')->orderBy('id', 'desc');
                break;
            case 'oldest':
                $query->orderBy('created_at', 'asc')->orderBy('id', 'asc');
                break;
            case 'name_desc':
                $query->orderBy('name', 'desc');
                break;
            case 'most_used':
                $query->orderBy('deals_count', 'desc')->orderBy('name', 'asc');
                break;
            case 'name_asc':
            default:
                $query->orderBy('name', 'asc');
                break;
        }

        $categories = $query->get();

        $total = Category::count();
        $active = Category::where('is_active', true)->count();
        $inactive = Category::where('is_active', false)->count();
        $usedInDeals = Category::has('deals')->count();

        return response()->json([
            'success'    => true,
            'categories' => $categories,
            'summary'    => [
                'total'         => $total,
                'active'        => $active,
                'inactive'      => $inactive,
                'used_in_deals' => $usedInDeals,
            ],
        ]);
    }

    /**
     * Create a new category (Admin).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:categories,name',
            'slug'        => 'nullable|string|max:120|unique:categories,slug',
            'description' => 'nullable|string|max:500',
            'icon'        => 'nullable|string|max:100',
            'is_active'   => 'nullable|boolean',
        ]);

        $slug = !empty($validated['slug'])
            ? Str::slug($validated['slug'])
            : Str::slug($validated['name']);

        if (empty($slug)) {
            return response()->json(['success' => false, 'message' => 'A valid slug could not be generated from the category name.'], 422);
        }

        if (Category::where('slug', $slug)->exists()) {
            return response()->json(['success' => false, 'message' => 'This slug already exists. Please use a unique slug.'], 422);
        }

        $category = Category::create([
            'name'        => trim($validated['name']),
            'slug'        => $slug,
            'description' => $validated['description'] ?? null,
            'icon'        => !empty($validated['icon']) ? trim($validated['icon']) : 'layers',
            'is_active'   => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        $category->loadCount('deals');

        return response()->json([
            'success'  => true,
            'message'  => 'Category created successfully.',
            'category' => $category,
        ], 201);
    }

    /**
     * Update a category (Admin).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $category = Category::findOrFail($id);

        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:categories,name,' . $category->id,
            'slug'        => 'nullable|string|max:120|unique:categories,slug,' . $category->id,
            'description' => 'nullable|string|max:500',
            'icon'        => 'nullable|string|max:100',
            'is_active'   => 'boolean',
        ]);

        $slug = array_key_exists('slug', $validated) && $validated['slug'] !== null && $validated['slug'] !== ''
            ? Str::slug($validated['slug'])
            : $category->slug;

        if (empty($slug)) {
            $slug = Str::slug($validated['name']);
        }

        if (Category::where('slug', $slug)->where('id', '!=', $category->id)->exists()) {
            return response()->json(['success' => false, 'message' => 'This slug is already assigned to another category.'], 422);
        }

        $category->update([
            'name'        => trim($validated['name']),
            'slug'        => $slug,
            'description' => $validated['description'] ?? $category->description,
            'icon'        => array_key_exists('icon', $validated) ? ($validated['icon'] ?: 'layers') : $category->icon,
            'is_active'   => $validated['is_active'] ?? $category->is_active,
        ]);

        $category->loadCount('deals');

        return response()->json([
            'success'  => true,
            'message'  => 'Category updated successfully.',
            'category' => $category,
        ]);
    }

    /**
     * Delete a category (Admin). Preserves integrity when referenced by deals.
     */
    public function destroy(int $id): JsonResponse
    {
        $category = Category::withCount('deals')->findOrFail($id);

        if ($category->deals_count > 0) {
            return response()->json([
                'success' => false,
                'message' => "Cannot delete '{$category->name}' because it is used by {$category->deals_count} existing deal(s). Set its status to Inactive instead to preserve historical deal records.",
            ], 409);
        }

        $category->delete();

        return response()->json([
            'success' => true,
            'message' => 'Category deleted successfully.',
        ]);
    }
}
