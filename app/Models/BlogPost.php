<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BlogPost extends Model
{
    use HasFactory;

    protected $fillable = [
        'slug',
        'title',
        'excerpt',
        'content',
        'category',
        'tags',
        'featured_image',
        'featured_image_alt',
        'status',
        'meta_title',
        'meta_description',
        'canonical_url',
        'focus_keyword',
        'robots_index',
        'robots_follow',
        'og_title',
        'og_description',
        'og_image',
        'allow_comments',
        'is_featured',
        'views_count',
        'published_at',
        'scheduled_at',
        'author_id',
    ];

    protected function casts(): array
    {
        return [
            'tags'           => 'array',
            'robots_index'   => 'boolean',
            'robots_follow'  => 'boolean',
            'allow_comments' => 'boolean',
            'is_featured'    => 'boolean',
            'views_count'    => 'integer',
            'published_at'   => 'datetime',
            'scheduled_at'   => 'datetime',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function scopePublished($query)
    {
        return $query->where('status', 'published')
            ->where(function ($q) {
                $q->whereNull('published_at')->orWhere('published_at', '<=', now());
            });
    }
}
