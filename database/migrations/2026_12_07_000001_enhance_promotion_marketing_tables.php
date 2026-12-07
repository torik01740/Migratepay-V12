<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('banners')) {
            Schema::table('banners', function (Blueprint $table) {
                if (!Schema::hasColumn('banners', 'description')) {
                    $table->text('description')->nullable()->after('name');
                }
                if (!Schema::hasColumn('banners', 'campaign_type')) {
                    $table->string('campaign_type', 60)->default('promotional')->after('description');
                }
                if (!Schema::hasColumn('banners', 'priority')) {
                    $table->integer('priority')->default(10)->after('placement');
                }
                if (!Schema::hasColumn('banners', 'views_count')) {
                    $table->unsignedBigInteger('views_count')->default(0)->after('elements');
                }
                if (!Schema::hasColumn('banners', 'clicks_count')) {
                    $table->unsignedBigInteger('clicks_count')->default(0)->after('views_count');
                }
                if (!Schema::hasColumn('banners', 'is_template')) {
                    $table->boolean('is_template')->default(false)->after('clicks_count');
                }
            });
        }

        if (Schema::hasTable('coupons')) {
            Schema::table('coupons', function (Blueprint $table) {
                if (!Schema::hasColumn('coupons', 'name')) {
                    $table->string('name', 150)->nullable()->after('id');
                }
                if (!Schema::hasColumn('coupons', 'description')) {
                    $table->text('description')->nullable()->after('code');
                }
                if (!Schema::hasColumn('coupons', 'coupon_category')) {
                    $table->string('coupon_category', 60)->default('promotional')->after('description');
                }
                if (!Schema::hasColumn('coupons', 'max_discount_amount')) {
                    $table->decimal('max_discount_amount', 15, 2)->nullable()->after('discount_value');
                }
                if (!Schema::hasColumn('coupons', 'min_deal_amount')) {
                    $table->decimal('min_deal_amount', 15, 2)->nullable()->after('max_discount_amount');
                }
                if (!Schema::hasColumn('coupons', 'applies_to_fee_side')) {
                    $table->string('applies_to_fee_side', 30)->default('all')->after('min_deal_amount');
                }
                if (!Schema::hasColumn('coupons', 'new_users_only')) {
                    $table->boolean('new_users_only')->default(false)->after('usage_per_user');
                }
                if (!Schema::hasColumn('coupons', 'require_verified')) {
                    $table->boolean('require_verified')->default(false)->after('new_users_only');
                }
                if (!Schema::hasColumn('coupons', 'eligible_categories')) {
                    $table->json('eligible_categories')->nullable()->after('require_verified');
                }
                if (!Schema::hasColumn('coupons', 'eligible_user_groups')) {
                    $table->string('eligible_user_groups', 60)->default('all')->after('eligible_categories');
                }
            });
        }

        if (!Schema::hasTable('broadcast_campaigns')) {
            Schema::create('broadcast_campaigns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('title', 200);
                $table->longText('message');
                $table->text('plain_text')->nullable();
                $table->string('category', 60)->default('announcement');
                $table->string('priority', 30)->default('normal');
                $table->string('audience_type', 60)->default('all');
                $table->json('audience_filters')->nullable();
                $table->string('attachment_url', 500)->nullable();
                $table->string('cta_label', 120)->nullable();
                $table->string('cta_url', 500)->nullable();
                $table->boolean('is_rich_text')->default(true);
                $table->string('status', 40)->default('draft');
                $table->dateTime('scheduled_at')->nullable();
                $table->dateTime('sent_at')->nullable();
                $table->unsignedInteger('estimated_recipients')->default(0);
                $table->unsignedInteger('delivered_count')->default(0);
                $table->unsignedInteger('failed_count')->default(0);
                $table->unsignedInteger('read_count')->default(0);
                $table->unsignedInteger('click_count')->default(0);
                $table->timestamps();

                $table->index(['status', 'scheduled_at']);
                $table->index('category');
            });
        }

        if (!Schema::hasTable('broadcast_recipients')) {
            Schema::create('broadcast_recipients', function (Blueprint $table) {
                $table->id();
                $table->foreignId('campaign_id')->constrained('broadcast_campaigns')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('notification_id')->nullable()->constrained('notifications')->nullOnDelete();
                $table->string('status', 30)->default('queued');
                $table->string('failure_reason', 255)->nullable();
                $table->dateTime('delivered_at')->nullable();
                $table->dateTime('read_at')->nullable();
                $table->dateTime('clicked_at')->nullable();
                $table->timestamps();

                $table->unique(['campaign_id', 'user_id']);
                $table->index(['campaign_id', 'status']);
                $table->index(['user_id', 'read_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('broadcast_recipients');
        Schema::dropIfExists('broadcast_campaigns');

        if (Schema::hasTable('coupons')) {
            Schema::table('coupons', function (Blueprint $table) {
                foreach ([
                    'name', 'description', 'coupon_category', 'max_discount_amount', 'min_deal_amount',
                    'applies_to_fee_side', 'new_users_only', 'require_verified', 'eligible_categories', 'eligible_user_groups',
                ] as $col) {
                    if (Schema::hasColumn('coupons', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('banners')) {
            Schema::table('banners', function (Blueprint $table) {
                foreach (['description', 'campaign_type', 'priority', 'views_count', 'clicks_count', 'is_template'] as $col) {
                    if (Schema::hasColumn('banners', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
