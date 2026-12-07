@php
    $banner = $homepageBanners[$slot] ?? ($slot === 'above_header' ? ($activeBanner ?? null) : null);
@endphp
@if($banner)
@php
    $design = is_array($banner->design) ? $banner->design : (json_decode($banner->design ?? '[]', true) ?: []);
    $elements = is_array($banner->elements) ? $banner->elements : (json_decode($banner->elements ?? '[]', true) ?: []);
    $targeting = is_array($banner->targeting) ? $banner->targeting : (json_decode($banner->targeting ?? '[]', true) ?: []);
    $desktopVisible = $targeting['desktop_visible'] ?? true;
    $mobileVisible = $targeting['mobile_visible'] ?? true;

    $bgColor = $design['bg_color'] ?? '#155EEF';
    $bgGradient = $design['bg_gradient'] ?? '';
    $bgImage = $design['bg_image'] ?? '';
    $textColor = $design['text_color'] ?? '#FFFFFF';
    $borderRadius = (int) ($design['border_radius'] ?? ($slot === 'above_header' ? 0 : 20));
    $minHeight = (int) ($design['height'] ?? ($slot === 'above_header' ? 54 : 180));
    $isCanvasMode = ($design['mode'] ?? '') === 'canvas';
    $showClose = $design['show_close'] ?? true;

    $bgStyle = $bgGradient ?: $bgColor;
    if ($bgImage) {
        $safeBgImg = e($bgImage);
        $bgStyle = "linear-gradient(rgba(10,17,40,0.45), rgba(10,17,40,0.45)), url('{$safeBgImg}') center/cover no-repeat";
    }
@endphp

<div
    id="mp-banner-slot-{{ $slot }}-{{ $banner->id }}"
    class="mp-promo-slot mp-slot-{{ $slot }} {{ !$desktopVisible ? 'mp-hide-desktop' : '' }} {{ !$mobileVisible ? 'mp-hide-mobile' : '' }}"
    data-banner-id="{{ $banner->id }}"
    style="{{ $slot === 'above_header' ? 'position: relative; z-index: 2000;' : 'max-width: 1200px; margin: 20px auto; padding: 0 24px; position: relative; z-index: 20;' }}"
>
    @if($isCanvasMode)
        {{-- Responsive Rich Visual Canvas Banner --}}
        <div
            class="mp-canvas-banner"
            style="background: {{ $bgStyle }}; color: {{ $textColor }}; border-radius: {{ $borderRadius }}px; min-height: {{ $minHeight }}px; position: relative; overflow: hidden; padding: 24px 32px; display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);"
        >
            {{-- Decorative Artwork / Image Layers --}}
            @foreach($elements as $el)
                @php
                    $elType = $el['type'] ?? 'text';
                    $hideMobile = !empty($el['mobileHidden']);
                @endphp
                @if($elType === 'image' && !empty($el['src']))
                    <div class="mp-banner-img-layer {{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                         style="flex-shrink: 0; max-width: {{ (int)($el['width'] ?? 180) }}px; opacity: {{ $el['opacity'] ?? 1 }}; transform: rotate({{ (int)($el['rotation'] ?? 0) }}deg); border-radius: {{ (int)($el['borderRadius'] ?? 12) }}px; overflow: hidden;">
                        <img src="{{ $el['src'] }}" alt="{{ $el['alt'] ?? $banner->name }}" style="width: 100%; height: auto; display: block; object-fit: contain;" />
                    </div>
                @endif
            @endforeach

            {{-- Primary Text, Coupon Badges & CTA Flow (Clean Responsive Stack on Mobile!) --}}
            <div style="flex: 1 1 280px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; min-width: 0; z-index: 2;">
                @foreach($elements as $el)
                    @php
                        $elType = $el['type'] ?? 'text';
                        $hideMobile = !empty($el['mobileHidden']);
                        $elColor = $el['color'] ?? $textColor;
                        $fSize = (int)($el['fontSize'] ?? 16);
                        $fWeight = $el['fontWeight'] ?? 700;
                    @endphp
                    @if($elType === 'badge' || $elType === 'promo_label' || $elType === 'discount_badge')
                        <span class="{{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                              style="background: {{ $el['bgColor'] ?? '#FACC15' }}; color: {{ $elColor !== $textColor ? $elColor : '#0F172A' }}; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;">
                            {{ $el['content'] ?? '' }}
                        </span>
                    @elseif($elType === 'heading')
                        <h3 class="{{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                            style="margin: 0; font-size: clamp(20px, 3vw, {{ max(18, $fSize) }}px); font-weight: {{ $fWeight }}; color: {{ $elColor }}; line-height: 1.2;">
                            {{ $el['content'] ?? '' }}
                        </h3>
                    @elseif(in_array($elType, ['subheading', 'paragraph', 'text', 'description', 'rich_text', 'price']))
                        <p class="{{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                           style="margin: 0; font-size: {{ $fSize }}px; font-weight: {{ $fWeight }}; color: {{ $elColor }}; line-height: 1.45; opacity: 0.94;">
                            {{ strip_tags((string)($el['content'] ?? '')) }}
                        </p>
                    @elseif($elType === 'coupon')
                        <div class="{{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                             style="display: inline-flex; align-items: center; gap: 8px; background: rgba(15, 23, 42, 0.45); border: 1.5px dashed rgba(255,255,255,0.65); padding: 6px 14px; border-radius: 10px; font-size: 13px; font-weight: 700; color: #FFFFFF;">
                            <span>{{ $el['label'] ?? 'Use code:' }}</span>
                            <strong style="font-family: 'JetBrains Mono', monospace; color: #FACC15; letter-spacing: 0.06em;">{{ $el['content'] ?? '' }}</strong>
                        </div>
                    @elseif($elType === 'countdown' && !empty($el['targetDate']))
                        <div class="mp-countdown-chip {{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                             data-countdown="{{ $el['targetDate'] }}"
                             style="font-size: 12px; font-weight: 800; background: rgba(255,255,255,0.16); padding: 4px 10px; border-radius: 8px;">
                            Ends: {{ \Carbon\Carbon::parse($el['targetDate'])->format('M d, Y') }}
                        </div>
                    @elseif($elType === 'button' || $elType === 'cta')
                        <a href="{{ $el['link'] ?? '/auth' }}"
                           onclick="if(window.mpTrackBanner) window.mpTrackBanner({{ $banner->id }}, 'click')"
                           class="{{ $hideMobile ? 'mp-hide-mobile' : '' }}"
                           style="margin-top: 4px; background: {{ $el['bgColor'] ?? '#FACC15' }}; color: {{ $el['textColor'] ?? '#0F172A' }}; padding: 10px 22px; border-radius: {{ (int)($el['borderRadius'] ?? 999) }}px; font-weight: 800; font-size: 14px; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 6px 18px rgba(0,0,0,0.18);">
                            {{ str_replace('→', '', (string)($el['content'] ?? 'Learn More')) }}
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                        </a>
                    @endif
                @endforeach
            </div>

            @if($showClose)
                <button
                    type="button"
                    aria-label="Close promotion banner"
                    onclick="document.getElementById('mp-banner-slot-{{ $slot }}-{{ $banner->id }}').style.display='none';"
                    style="position: absolute; right: 14px; top: 12px; background: rgba(15,23,42,0.28); border: none; color: {{ $textColor }}; width: 28px; height: 28px; border-radius: 999px; cursor: pointer; display: flex; align-items: center; justify-content: center;"
                >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
            @endif
        </div>
    @else
        {{-- Classic Compact Strip Banner (preserving backward compatibility cleanly) --}}
        <div
            style="background: {{ $bgStyle }}; color: {{ $textColor }}; display: flex; align-items: center; justify-content: center; gap: 20px; padding: 12px 44px 12px 24px; position: relative; flex-wrap: wrap; border-radius: {{ $borderRadius }}px;"
        >
            @foreach($elements as $element)
                @php $t = $element['type'] ?? 'text'; @endphp
                @if($t === 'heading')
                    <strong style="font-size: {{ $element['fontSize'] ?? 15 }}px; font-weight: {{ $element['fontWeight'] ?? 800 }}; letter-spacing: 0.04em; text-transform: uppercase;">{{ $element['content'] ?? '' }}</strong>
                @elseif(in_array($t, ['description', 'text', 'paragraph', 'subheading']))
                    <span style="font-size: {{ $element['fontSize'] ?? 14 }}px; font-weight: 500;">{{ strip_tags((string)($element['content'] ?? '')) }}</span>
                @elseif($t === 'coupon')
                    <code style="background: rgba(255,255,255,0.18); padding: 2px 10px; border-radius: 6px; font-weight: 800;">{{ $element['content'] ?? '' }}</code>
                @elseif($t === 'button' || $t === 'cta')
                    <a href="{{ $element['link'] ?? '#' }}"
                       onclick="if(window.mpTrackBanner) window.mpTrackBanner({{ $banner->id }}, 'click')"
                       style="background: {{ $element['bgColor'] ?? $textColor }}; color: {{ $element['textColor'] ?? $bgColor }}; padding: 6px 18px; border-radius: 999px; font-weight: 800; font-size: 13px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
                        {{ str_replace('→', '', (string)($element['content'] ?? 'View Offer')) }}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    </a>
                @endif
            @endforeach

            @if($showClose)
                <button
                    type="button"
                    aria-label="Close banner"
                    onclick="document.getElementById('mp-banner-slot-{{ $slot }}-{{ $banner->id }}').style.display='none'; if(document.getElementById('site-header')) document.getElementById('site-header').style.top='0';"
                    style="position: absolute; right: 16px; top: 50%; transform: translateY(-50%); background: none; border: none; color: {{ $textColor }}; cursor: pointer; opacity: 0.8; padding: 4px; display: flex;"
                >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
            @endif
        </div>
    @endif
</div>

@once
<style>
    @media (max-width: 768px) {
        .mp-hide-mobile { display: none !important; }
        .mp-canvas-banner { padding: 18px 20px !important; text-align: left; }
        .mp-banner-img-layer { max-width: 110px !important; }
    }
    @media (min-width: 769px) {
        .mp-hide-desktop { display: none !important; }
    }
</style>
<script>
    window.mpTrackBanner = function(bannerId, eventName) {
        try {
            var token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            fetch('/api/public/banners/' + bannerId + '/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': token },
                body: JSON.stringify({ event: eventName }),
                keepalive: true
            }).catch(function(){});
        } catch (e) {}
    };
</script>
@endonce
@endif
