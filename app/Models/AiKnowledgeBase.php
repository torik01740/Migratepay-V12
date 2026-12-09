<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiKnowledgeBase extends Model
{
    use HasFactory;

    protected $fillable = [
        'slug',
        'question',
        'answer',
        'excerpt',
        'featured_image',
        'category',
        'kb_category_id',
        'keywords',
        'status',
        'is_featured',
        'sort_order',
        'views_count',
        'search_hits',
        'helpful_count',
        'not_helpful_count',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'is_featured'       => 'boolean',
            'sort_order'        => 'integer',
            'views_count'       => 'integer',
            'search_hits'       => 'integer',
            'helpful_count'     => 'integer',
            'not_helpful_count' => 'integer',
        ];
    }

    public function kbCategory(): BelongsTo
    {
        return $this->belongsTo(KbCategory::class, 'kb_category_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function feedback(): HasMany
    {
        return $this->hasMany(KbArticleFeedback::class, 'article_id');
    }
}
