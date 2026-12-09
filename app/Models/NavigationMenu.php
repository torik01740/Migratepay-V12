<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class NavigationMenu extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'location',
        'menu_type',
        'description',
        'is_active',
        'is_published',
        'draft_items',
        'version',
        'published_at',
        'created_by',
        'updated_by',
    ];

    protected $casts = [
        'is_active'    => 'boolean',
        'is_published' => 'boolean',
        'draft_items'  => 'array',
        'version'      => 'integer',
        'published_at' => 'datetime',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(NavigationMenuItem::class, 'navigation_menu_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function rootItems(): HasMany
    {
        return $this->hasMany(NavigationMenuItem::class, 'navigation_menu_id')
            ->whereNull('parent_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }
}
