<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class NavigationMenuItem extends Model
{
    protected $fillable = [
        'navigation_menu_id',
        'parent_id',
        'label',
        'url',
        'item_type',
        'reference_id',
        'reference_slug',
        'icon',
        'target',
        'css_class',
        'is_visible',
        'sort_order',
        'depth',
        'meta',
    ];

    protected $casts = [
        'is_visible'   => 'boolean',
        'sort_order'   => 'integer',
        'depth'        => 'integer',
        'reference_id' => 'integer',
        'meta'         => 'array',
    ];

    public function menu(): BelongsTo
    {
        return $this->belongsTo(NavigationMenu::class, 'navigation_menu_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }
}
