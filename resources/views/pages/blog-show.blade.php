@extends('layouts.frontend')

@section('title', ($post->meta_title ?: $post->title) . ' | MigratePay')

@push('meta')
    @php
        $metaDesc = $post->meta_description ?: ($post->excerpt ?: Str::limit(strip_tags($post->content), 155));
        $canonical = $post->canonical_url ?: url('/blog/' . $post->slug);
        $robots = ($post->robots_index ? 'index' : 'noindex') . ', ' . ($post->robots_follow ? 'follow' : 'nofollow');
        $ogTitle = $post->og_title ?: ($post->meta_title ?: $post->title);
        $ogDesc = $post->og_description ?: $metaDesc;
        $ogImage = $post->og_image ?: $post->featured_image;
        $authorName = $post->author ? ($post->author->display_name ?: $post->author->name) : 'MigratePay Editorial';
    @endphp
    <meta name="description" content="{{ $metaDesc }}">
    <meta name="robots" content="{{ $robots }}">
    <link rel="canonical" href="{{ $canonical }}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="{{ $ogTitle }}">
    <meta property="og:description" content="{{ $ogDesc }}">
    <meta property="og:url" content="{{ $canonical }}">
    @if($ogImage)
        <meta property="og:image" content="{{ Str::startsWith($ogImage, ['http://', 'https://']) ? $ogImage : url($ogImage) }}">
    @endif
    <script type="application/ld+json">
        {!! json_encode([
            '@context'      => 'https://schema.org',
            '@type'         => 'BlogPosting',
            'headline'      => $post->title,
            'description'   => $metaDesc,
            'url'           => $canonical,
            'datePublished' => optional($post->published_at ?? $post->created_at)->toIso8601String(),
            'dateModified'  => optional($post->updated_at)->toIso8601String(),
            'author'        => ['@type' => 'Person', 'name' => $authorName],
            'publisher'     => ['@type' => 'Organization', 'name' => 'MigratePay'],
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) !!}
    </script>
@endpush

@section('content')
@if(!empty($isPreview) && $post->status !== 'published')
    <div style="max-width: 860px; margin: 152px auto -102px; padding: 0 20px; position: relative; z-index: 20;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 4px 12px rgba(146,64,14,0.08);">
            <span>
                Instant Preview Mode — Current Status: {{ ucwords(str_replace('_', ' ', $post->status)) }} (not visible to public visitors)
            </span>
            <a href="/faitor" style="color:#155EEF;text-decoration:none;font-weight:800;">
                Return to Admin Tower →
            </a>
        </div>
    </div>
@endif
<article style="max-width: 860px; margin: 110px auto 72px; padding: 0 20px;">
    <a href="/blog" style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:#155EEF;text-decoration:none;margin-bottom:20px;">
        ← Back to MigratePay Blog
    </a>

    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        @if($post->category)
            <span style="background:#EFF6FF;color:#155EEF;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">
                {{ $post->category }}
            </span>
        @endif
        <span style="font-size:13px;color:#667085;">
            {{ optional($post->published_at ?? $post->created_at)->format('M j, Y') }} • {{ $authorName }}
        </span>
    </div>

    <h1 style="font-size:clamp(28px,4vw,42px);font-weight:900;color:#101828;line-height:1.18;margin-bottom:16px;">
        {{ $post->title }}
    </h1>

    @if($post->excerpt)
        <p style="font-size:17px;color:#475467;line-height:1.65;margin-bottom:24px;">
            {{ $post->excerpt }}
        </p>
    @endif

    @if($post->featured_image)
        <div style="border-radius:16px;overflow:hidden;margin-bottom:32px;border:1px solid #E5EAF2;">
            <img
                src="{{ $post->featured_image }}"
                alt="{{ $post->featured_image_alt ?: $post->title }}"
                style="width:100%;max-height:460px;object-fit:cover;display:block;"
            >
        </div>
    @endif

    <div class="blog-article-content" style="font-size:16px;line-height:1.8;color:#1D2939;">
        {!! $post->content !!}
    </div>

    @if(is_array($post->tags) && count($post->tags) > 0)
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:32px;padding-top:20px;border-top:1px solid #E5EAF2;">
            @foreach($post->tags as $tag)
                <span style="background:#F2F4F7;color:#344054;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;">
                    #{{ $tag }}
                </span>
            @endforeach
        </div>
    @endif
</article>
@endsection
