<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('blog_posts')) {
            Schema::table('blog_posts', function (Blueprint $table) {
                if (!Schema::hasColumn('blog_posts', 'tags')) {
                    $table->json('tags')->nullable()->after('category');
                }
                if (!Schema::hasColumn('blog_posts', 'featured_image_alt')) {
                    $table->string('featured_image_alt', 255)->nullable()->after('featured_image');
                }
                if (!Schema::hasColumn('blog_posts', 'meta_title')) {
                    $table->string('meta_title', 255)->nullable()->after('status');
                }
                if (!Schema::hasColumn('blog_posts', 'meta_description')) {
                    $table->text('meta_description')->nullable()->after('meta_title');
                }
                if (!Schema::hasColumn('blog_posts', 'canonical_url')) {
                    $table->string('canonical_url', 500)->nullable()->after('meta_description');
                }
                if (!Schema::hasColumn('blog_posts', 'focus_keyword')) {
                    $table->string('focus_keyword', 120)->nullable()->after('canonical_url');
                }
                if (!Schema::hasColumn('blog_posts', 'robots_index')) {
                    $table->boolean('robots_index')->default(true)->after('focus_keyword');
                }
                if (!Schema::hasColumn('blog_posts', 'robots_follow')) {
                    $table->boolean('robots_follow')->default(true)->after('robots_index');
                }
                if (!Schema::hasColumn('blog_posts', 'og_title')) {
                    $table->string('og_title', 255)->nullable()->after('robots_follow');
                }
                if (!Schema::hasColumn('blog_posts', 'og_description')) {
                    $table->text('og_description')->nullable()->after('og_title');
                }
                if (!Schema::hasColumn('blog_posts', 'og_image')) {
                    $table->string('og_image', 500)->nullable()->after('og_description');
                }
                if (!Schema::hasColumn('blog_posts', 'allow_comments')) {
                    $table->boolean('allow_comments')->default(true)->after('og_image');
                }
                if (!Schema::hasColumn('blog_posts', 'is_featured')) {
                    $table->boolean('is_featured')->default(false)->after('allow_comments');
                }
                if (!Schema::hasColumn('blog_posts', 'views_count')) {
                    $table->unsignedBigInteger('views_count')->default(0)->after('is_featured');
                }
                if (!Schema::hasColumn('blog_posts', 'published_at')) {
                    $table->timestamp('published_at')->nullable()->after('views_count');
                }
                if (!Schema::hasColumn('blog_posts', 'scheduled_at')) {
                    $table->timestamp('scheduled_at')->nullable()->after('published_at');
                }
            });
        }

        if (!Schema::hasTable('media_files')) {
            Schema::create('media_files', function (Blueprint $table) {
                $table->id();
                $table->string('uuid', 64)->unique();
                $table->string('disk', 32)->default('public');
                $table->string('path', 500);
                $table->string('original_name', 255);
                $table->string('display_name', 255);
                $table->string('mime_type', 120);
                $table->string('extension', 24);
                $table->string('category', 40)->default('other');
                $table->unsignedBigInteger('size_bytes')->default(0);
                $table->string('alt_text', 255)->nullable();
                $table->text('caption')->nullable();
                $table->text('description')->nullable();
                $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('status', 32)->default('active');
                $table->timestamps();

                $table->index(['category', 'status']);
                $table->index('created_at');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('media_files');

        if (Schema::hasTable('blog_posts')) {
            Schema::table('blog_posts', function (Blueprint $table) {
                $cols = [
                    'tags', 'featured_image_alt', 'meta_title', 'meta_description',
                    'canonical_url', 'focus_keyword', 'robots_index', 'robots_follow',
                    'og_title', 'og_description', 'og_image', 'allow_comments',
                    'is_featured', 'views_count', 'published_at', 'scheduled_at',
                ];
                $existing = array_filter($cols, fn ($c) => Schema::hasColumn('blog_posts', $c));
                if (!empty($existing)) {
                    $table->dropColumn($existing);
                }
            });
        }
    }
};
