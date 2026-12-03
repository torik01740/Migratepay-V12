<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Banner;
use App\Models\BlogPost;
use App\Models\MediaFile;
use App\Models\PaymentGateway;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MediaController extends Controller
{
    protected const ALLOWED_MIME_MAP = [
        // Images
        'image/jpeg'      => ['image', 'jpg'],
        'image/png'       => ['image', 'png'],
        'image/webp'      => ['image', 'webp'],
        'image/gif'       => ['image', 'gif'],
        'image/svg+xml'   => ['image', 'svg'],
        // Videos
        'video/mp4'       => ['video', 'mp4'],
        'video/webm'      => ['video', 'webm'],
        'video/quicktime' => ['video', 'mov'],
        // Audio
        'audio/mpeg'      => ['audio', 'mp3'],
        'audio/wav'       => ['audio', 'wav'],
        'audio/ogg'       => ['audio', 'ogg'],
        // PDFs & Documents
        'application/pdf'                                                               => ['pdf', 'pdf'],
        'application/msword'                                                            => ['document', 'doc'],
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'       => ['document', 'docx'],
        'application/vnd.ms-excel'                                                      => ['document', 'xls'],
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'             => ['document', 'xlsx'],
        'text/plain'                                                                    => ['document', 'txt'],
        'text/csv'                                                                      => ['document', 'csv'],
        // Archives
        'application/zip' => ['archive', 'zip'],
    ];

    /**
     * Paginated, filterable Media Vault listing with real server disk storage telemetry.
     */
    public function index(Request $request): JsonResponse
    {
        $query = MediaFile::with('uploader:id,name,email');

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('display_name', 'like', $like)
                    ->orWhere('original_name', 'like', $like)
                    ->orWhere('extension', 'like', $like)
                    ->orWhere('mime_type', 'like', $like)
                    ->orWhere('alt_text', 'like', $like)
                    ->orWhere('description', 'like', $like);
            });
        }

        if ($category = trim((string) $request->query('category', 'all'))) {
            if ($category !== 'all') {
                $query->where('category', $category);
            }
        }

        if ($status = trim((string) $request->query('status', 'all'))) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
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
            'name_asc'  => $query->orderBy('display_name', 'asc'),
            'name_desc' => $query->orderBy('display_name', 'desc'),
            'size_desc' => $query->orderBy('size_bytes', 'desc'),
            'size_asc'  => $query->orderBy('size_bytes', 'asc'),
            default     => $query->orderBy('created_at', 'desc'),
        };

        $perPage = min(48, max(6, (int) $request->query('per_page', 12)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'success'        => true,
            'media'          => $paginated->items(),
            'pagination'     => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
                'from'         => $paginated->firstItem() ?? 0,
                'to'           => $paginated->lastItem() ?? 0,
            ],
            'storage'        => $this->getRealStorageMetrics(),
            'max_upload_mb'  => $this->getServerMaxUploadMb(),
            'counts'         => [
                'all'      => MediaFile::count(),
                'image'    => MediaFile::where('category', 'image')->count(),
                'video'    => MediaFile::where('category', 'video')->count(),
                'audio'    => MediaFile::where('category', 'audio')->count(),
                'pdf'      => MediaFile::where('category', 'pdf')->count(),
                'document' => MediaFile::where('category', 'document')->count(),
                'archive'  => MediaFile::where('category', 'archive')->count(),
            ],
        ]);
    }

    /**
     * Multi-file secure upload inspecting real MIME signatures.
     */
    public function upload(Request $request): JsonResponse
    {
        $maxKb = max(2048, $this->getServerMaxUploadMb() * 1024);
        $request->validate([
            'files'   => 'nullable|array|min:1|max:20',
            'files.*' => "file|max:{$maxKb}",
            'file'    => "nullable|file|max:{$maxKb}",
            'alt_text' => 'nullable|string|max:255',
        ]);

        $uploadedFiles = [];
        if ($request->hasFile('files')) {
            $uploadedFiles = $request->file('files');
        } elseif ($request->hasFile('file')) {
            $uploadedFiles = [$request->file('file')];
        }

        if (empty($uploadedFiles)) {
            return response()->json(['success' => false, 'message' => 'No valid files received.'], 422);
        }

        $created = [];
        $errors = [];

        foreach ($uploadedFiles as $file) {
            $realPath = $file->getRealPath();
            $detectedMime = $realPath && function_exists('mime_content_type')
                ? @mime_content_type($realPath)
                : $file->getMimeType();
            $mime = strtolower((string) ($detectedMime ?: $file->getClientMimeType()));

            // Prevent SVG XSS or executable PHP masking
            if ($mime === 'text/html' || $mime === 'application/x-php' || str_contains($mime, 'php')) {
                $errors[] = "{$file->getClientOriginalName()}: Unsupported or unsafe file format.";
                continue;
            }

            if (!isset(self::ALLOWED_MIME_MAP[$mime])) {
                $errors[] = "{$file->getClientOriginalName()}: Unsupported MIME type ({$mime}).";
                continue;
            }

            [$category, $safeExt] = self::ALLOWED_MIME_MAP[$mime];
            $uuid = (string) Str::uuid();
            $originalName = $file->getClientOriginalName();
            $baseName = pathinfo($originalName, PATHINFO_FILENAME);
            $safeFilename = Str::slug($baseName ?: 'asset', '-') . '-' . substr($uuid, 0, 8) . '.' . $safeExt;

            if ($mime === 'image/svg+xml') {
                $rawSvg = (string) @file_get_contents($realPath);
                if (preg_match('/<script\b|on\w+\s*=|javascript:/i', $rawSvg)) {
                    $errors[] = "{$originalName}: SVG contains unsafe scripts.";
                    continue;
                }
            }

            $storedPath = $file->storeAs('media', $safeFilename, 'public');

            $media = MediaFile::create([
                'uuid'          => $uuid,
                'disk'          => 'public',
                'path'          => $storedPath,
                'original_name' => $originalName,
                'display_name'  => $originalName,
                'mime_type'     => $mime,
                'extension'     => strtoupper($safeExt),
                'category'      => $category,
                'size_bytes'    => (int) $file->getSize(),
                'alt_text'      => $request->input('alt_text') ?: null,
                'uploaded_by'   => Auth::id(),
                'status'        => 'active',
            ]);

            $created[] = $media->load('uploader:id,name,email');
        }

        if (empty($created)) {
            return response()->json([
                'success' => false,
                'message' => $errors[0] ?? 'All uploads failed validation.',
                'errors'  => $errors,
            ], 422);
        }

        AuditLogService::log('media.uploaded', 'Uploaded ' . count($created) . ' media file(s)', 'MediaFile');

        return response()->json([
            'success' => true,
            'message' => count($created) . ' file(s) uploaded successfully.',
            'media'   => $created[0],
            'items'   => $created,
            'errors'  => $errors,
        ], 201);
    }

    /**
     * Update file metadata (rename, alt text, caption, description, category, status).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $media = MediaFile::findOrFail($id);

        $validated = $request->validate([
            'display_name' => 'required|string|max:255',
            'alt_text'     => 'nullable|string|max:255',
            'caption'      => 'nullable|string|max:1000',
            'description'  => 'nullable|string|max:2000',
            'category'     => 'nullable|in:image,video,audio,pdf,document,archive,other',
            'status'       => 'nullable|in:active,archived',
        ]);

        $media->update([
            'display_name' => trim($validated['display_name']),
            'alt_text'     => $validated['alt_text'] ?? $media->alt_text,
            'caption'      => $validated['caption'] ?? $media->caption,
            'description'  => $validated['description'] ?? $media->description,
            'category'     => $validated['category'] ?? $media->category,
            'status'       => $validated['status'] ?? $media->status,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Media metadata updated.',
            'media'   => $media->fresh('uploader:id,name,email'),
        ]);
    }

    /**
     * Replace underlying asset file safely while preserving UUID and external URLs.
     */
    public function replace(Request $request, int $id): JsonResponse
    {
        $media = MediaFile::findOrFail($id);
        $maxKb = max(2048, $this->getServerMaxUploadMb() * 1024);

        $request->validate([
            'file' => "required|file|max:{$maxKb}",
        ]);

        $file = $request->file('file');
        $realPath = $file->getRealPath();
        $mime = strtolower((string) (@mime_content_type($realPath) ?: $file->getClientMimeType()));

        if (!isset(self::ALLOWED_MIME_MAP[$mime])) {
            return response()->json(['success' => false, 'message' => "Unsupported file format ({$mime})."], 422);
        }

        if ($mime === 'image/svg+xml') {
            $rawSvg = (string) @file_get_contents($realPath);
            if (preg_match('/<script\b|on\w+\s*=|javascript:/i', $rawSvg)) {
                return response()->json(['success' => false, 'message' => 'SVG contains unsafe scripts.'], 422);
            }
        }

        [$category, $safeExt] = self::ALLOWED_MIME_MAP[$mime];
        $safeFilename = Str::slug(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME) ?: 'asset', '-')
            . '-' . substr($media->uuid, 0, 8) . '.' . $safeExt;

        $oldPath = $media->path;
        $newPath = $file->storeAs('media', $safeFilename, 'public');

        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk($media->disk ?: 'public')->delete($oldPath);
        }

        $media->update([
            'path'          => $newPath,
            'original_name' => $file->getClientOriginalName(),
            'mime_type'     => $mime,
            'extension'     => strtoupper($safeExt),
            'category'      => $category,
            'size_bytes'    => (int) $file->getSize(),
        ]);

        AuditLogService::log('media.replaced', "Replaced media asset #{$media->id}", 'MediaFile', $media->id);

        return response()->json([
            'success' => true,
            'message' => 'Asset file replaced successfully.',
            'media'   => $media->fresh('uploader:id,name,email'),
        ]);
    }

    /**
     * Delete asset safely, enforcing active reference checks against blog posts & banners.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $media = MediaFile::findOrFail($id);
        $force = $request->boolean('force');

        $references = $this->findActiveReferences($media);
        if (!empty($references) && !$force) {
            return response()->json([
                'success'    => false,
                'message'    => 'This asset is currently referenced by published or draft content: ' . implode(', ', $references) . '.',
                'references' => $references,
            ], 409);
        }

        Storage::disk($media->disk ?: 'public')->delete($media->path);
        $media->delete();

        AuditLogService::log('media.deleted', "Deleted media #{$id} ({$media->display_name})", 'MediaFile', $id);

        return response()->json([
            'success' => true,
            'message' => 'Media asset deleted.',
        ]);
    }

    /**
     * Bulk operations (delete with safeguard or category update).
     */
    public function bulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action'   => 'required|in:delete,category,archive,activate',
            'ids'      => 'required|array|min:1',
            'ids.*'    => 'integer|exists:media_files,id',
            'category' => 'nullable|in:image,video,audio,pdf,document,archive,other',
            'force'    => 'nullable|boolean',
        ]);

        $items = MediaFile::whereIn('id', $validated['ids'])->get();
        $action = $validated['action'];

        if ($action === 'category') {
            if (empty($validated['category'])) {
                return response()->json(['success' => false, 'message' => 'Target category is required.'], 422);
            }
            MediaFile::whereIn('id', $validated['ids'])->update(['category' => $validated['category']]);
            return response()->json(['success' => true, 'message' => 'Category updated for selected items.']);
        }

        if ($action === 'archive' || $action === 'activate') {
            MediaFile::whereIn('id', $validated['ids'])->update(['status' => $action === 'archive' ? 'archived' : 'active']);
            return response()->json(['success' => true, 'message' => 'Status updated for selected items.']);
        }

        $skipped = [];
        $deletedCount = 0;
        $force = (bool) ($validated['force'] ?? false);

        foreach ($items as $media) {
            $refs = $this->findActiveReferences($media);
            if (!empty($refs) && !$force) {
                $skipped[] = $media->display_name . ' (' . implode(', ', $refs) . ')';
                continue;
            }
            Storage::disk($media->disk ?: 'public')->delete($media->path);
            $media->delete();
            $deletedCount++;
        }

        return response()->json([
            'success' => $deletedCount > 0 || empty($skipped),
            'message' => empty($skipped)
                ? "{$deletedCount} file(s) deleted."
                : "Deleted {$deletedCount} file(s); skipped referenced items: " . implode('; ', $skipped),
            'skipped' => $skipped,
        ], empty($skipped) || $deletedCount > 0 ? 200 : 409);
    }

    /**
     * Serve stored media asset reliably without relying on Windows symlink setup.
     */
    public function serveFile(Request $request, string $uuid): BinaryFileResponse
    {
        $media = MediaFile::where('uuid', $uuid)->firstOrFail();
        $fullPath = Storage::disk($media->disk ?: 'public')->path($media->path);

        if (!is_file($fullPath)) {
            abort(404);
        }

        $disposition = $request->boolean('download') ? 'attachment' : 'inline';
        return response()->file($fullPath, [
            'Content-Type'           => $media->mime_type,
            'Content-Disposition'    => "{$disposition}; filename=\"" . addslashes($media->original_name) . '"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control'          => 'public, max-age=86400',
        ]);
    }

    protected function findActiveReferences(MediaFile $media): array
    {
        $urlNeedle = $media->url;
        $refs = [];

        $blogMatches = BlogPost::where('featured_image', 'like', "%{$urlNeedle}%")
            ->orWhere('og_image', 'like', "%{$urlNeedle}%")
            ->orWhere('content', 'like', "%{$urlNeedle}%")
            ->pluck('title');
        foreach ($blogMatches as $title) {
            $refs[] = "Blog: {$title}";
        }

        if (class_exists(Banner::class)) {
            $bannerCount = Banner::where('design', 'like', "%{$urlNeedle}%")
                ->orWhere('elements', 'like', "%{$urlNeedle}%")
                ->count();
            if ($bannerCount > 0) {
                $refs[] = "{$bannerCount} Notice Banner(s)";
            }
        }

        $gwCount = PaymentGateway::where('icon', 'like', "%{$urlNeedle}%")->count();
        if ($gwCount > 0) {
            $refs[] = "{$gwCount} Payment Gateway(s)";
        }

        return $refs;
    }

    protected function getRealStorageMetrics(): array
    {
        $usedBytes = (int) MediaFile::sum('size_bytes');
        $storagePath = Storage::disk('public')->path('');
        if (!is_dir($storagePath)) {
            @mkdir($storagePath, 0755, true);
        }

        $diskTotal = @disk_total_space($storagePath) ?: null;
        $diskFree = @disk_free_space($storagePath) ?: null;
        $diskUsed = ($diskTotal && $diskFree) ? max(0, $diskTotal - $diskFree) : $usedBytes;

        return [
            'library_bytes'       => $usedBytes,
            'library_formatted'   => $this->formatBytes($usedBytes),
            'disk_total_bytes'    => $diskTotal,
            'disk_total_formatted'=> $diskTotal ? $this->formatBytes((int) $diskTotal) : 'Unavailable',
            'disk_free_bytes'     => $diskFree,
            'disk_free_formatted' => $diskFree ? $this->formatBytes((int) $diskFree) : 'Unavailable',
            'used_percent'        => ($diskTotal && $diskTotal > 0) ? round(($usedBytes / $diskTotal) * 100, 2) : 0,
            'disk_used_percent'   => ($diskTotal && $diskTotal > 0) ? round(($diskUsed / $diskTotal) * 100, 1) : 0,
            'file_count'          => MediaFile::count(),
        ];
    }

    protected function getServerMaxUploadMb(): int
    {
        $parseIni = static function (?string $val): int {
            if (!$val) return 0;
            $unit = strtolower(substr(trim($val), -1));
            $num = (int) $val;
            return match ($unit) {
                'g' => $num * 1024,
                'm' => $num,
                'k' => max(1, (int) floor($num / 1024)),
                default => max(1, (int) floor($num / 1048576)),
            };
        };

        $upload = $parseIni(ini_get('upload_max_filesize'));
        $post = $parseIni(ini_get('post_max_size'));
        $effective = ($upload && $post) ? min($upload, $post) : max($upload, $post, 10);
        return max(2, $effective);
    }

    protected function formatBytes(int $bytes): string
    {
        if ($bytes >= 1073741824) {
            return number_format($bytes / 1073741824, 2) . ' GB';
        }
        if ($bytes >= 1048576) {
            return number_format($bytes / 1048576, 2) . ' MB';
        }
        if ($bytes >= 1024) {
            return number_format($bytes / 1024, 1) . ' KB';
        }
        return $bytes . ' B';
    }
}
