<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Additive Staff RBAC & Session Security Columns on existing `users` table
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'staff_code')) {
                $table->string('staff_code', 40)->nullable()->unique()->after('user_id_string');
            }
            if (!Schema::hasColumn('users', 'staff_role_key')) {
                $table->string('staff_role_key', 40)->nullable()->index()->after('role');
            }
            if (!Schema::hasColumn('users', 'is_protected_master')) {
                $table->boolean('is_protected_master')->default(false)->after('staff_role_key');
            }
            if (!Schema::hasColumn('users', 'staff_responsibilities')) {
                $table->json('staff_responsibilities')->nullable()->after('is_protected_master');
            }
            if (!Schema::hasColumn('users', 'staff_permissions')) {
                $table->json('staff_permissions')->nullable()->after('staff_responsibilities');
            }
            if (!Schema::hasColumn('users', 'token_version')) {
                $table->unsignedInteger('token_version')->default(1)->after('staff_permissions');
            }
            if (!Schema::hasColumn('users', 'session_invalidated_at')) {
                $table->timestamp('session_invalidated_at')->nullable()->after('token_version');
            }
            if (!Schema::hasColumn('users', 'last_login_at')) {
                $table->timestamp('last_login_at')->nullable()->after('last_seen_at');
            }
            if (!Schema::hasColumn('users', 'last_login_ip')) {
                $table->string('last_login_ip', 45)->nullable()->after('last_login_at');
            }
            if (!Schema::hasColumn('users', 'staff_created_by')) {
                $table->unsignedBigInteger('staff_created_by')->nullable()->after('last_login_ip');
            }
        });

        // 2. Tamper-resistant Staff Activity Audit Logs
        if (!Schema::hasTable('staff_activity_logs')) {
            Schema::create('staff_activity_logs', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('staff_id')->nullable()->index();
                $table->string('staff_code', 40)->nullable();
                $table->string('staff_name', 150)->nullable();
                $table->string('role_at_action', 60)->nullable();
                $table->string('action', 100)->index();
                $table->string('module', 80)->index();
                $table->string('target_type', 100)->nullable();
                $table->string('target_id', 80)->nullable();
                $table->json('previous_values')->nullable();
                $table->json('new_values')->nullable();
                $table->string('ip_address', 45)->nullable();
                $table->string('user_agent', 500)->nullable();
                $table->string('status', 24)->default('success')->index();
                $table->string('request_reference', 120)->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        // 3. Staff Active Sessions Registry (paired with Laravel `sessions` table)
        if (!Schema::hasTable('staff_sessions')) {
            Schema::create('staff_sessions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('session_id', 128)->index();
                $table->string('device_label', 120)->nullable();
                $table->string('browser', 80)->nullable();
                $table->string('platform', 80)->nullable();
                $table->string('ip_address', 45)->nullable();
                $table->string('location_hint', 120)->nullable();
                $table->timestamp('login_at')->nullable();
                $table->timestamp('last_activity_at')->nullable()->index();
                $table->boolean('is_revoked')->default(false)->index();
                $table->unsignedBigInteger('revoked_by')->nullable();
                $table->timestamp('revoked_at')->nullable();
                $table->timestamps();
            });
        }

        // 4. Navigation Menus & Hierarchical Menu Items
        if (!Schema::hasTable('navigation_menus')) {
            Schema::create('navigation_menus', function (Blueprint $table) {
                $table->id();
                $table->string('name', 120);
                $table->string('slug', 140)->unique();
                $table->string('location', 60)->default('unassigned')->index();
                $table->string('menu_type', 40)->default('header');
                $table->string('description', 300)->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->boolean('is_published')->default(true)->index();
                $table->json('draft_items')->nullable();
                $table->unsignedInteger('version')->default(1);
                $table->timestamp('published_at')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('navigation_menu_items')) {
            Schema::create('navigation_menu_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('navigation_menu_id')->constrained('navigation_menus')->cascadeOnDelete();
                $table->unsignedBigInteger('parent_id')->nullable()->index();
                $table->string('label', 120);
                $table->string('url', 500);
                $table->string('item_type', 40)->default('custom');
                $table->unsignedBigInteger('reference_id')->nullable();
                $table->string('reference_slug', 180)->nullable();
                $table->string('icon', 60)->nullable();
                $table->string('target', 20)->default('_self');
                $table->string('css_class', 120)->nullable();
                $table->boolean('is_visible')->default(true)->index();
                $table->unsignedInteger('sort_order')->default(0)->index();
                $table->unsignedTinyInteger('depth')->default(0);
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->foreign('parent_id')
                    ->references('id')
                    ->on('navigation_menu_items')
                    ->cascadeOnDelete();
            });
        }

        // Non-destructive Staff Authority Backfill (preserves passwords, roles, and access)
        $allAreas = [
            'core_operations',
            'content_engine',
            'promotion_marketing',
            'financial_control',
            'users_support',
            'settings',
        ];
        $allActions = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'manage', 'export'];

        $staffUsers = DB::table('users')
            ->where('role', '!=', 'user')
            ->orderBy('id')
            ->get(['id', 'role', 'staff_code', 'staff_role_key', 'staff_responsibilities']);

        foreach ($staffUsers as $idx => $u) {
            $rawRole = strtolower(str_replace(['_', ' '], '-', (string) $u->role));
            $isPrimary = ((int) $u->id === 1 || $idx === 0) && in_array($rawRole, ['admin', 'superadmin', 'master-controller'], true);

            $mappedRoleKey = match (true) {
                $isPrimary || in_array($rawRole, ['superadmin', 'master-controller'], true) => 'master_controller',
                $rawRole === 'admin' => 'admin',
                in_array($rawRole, ['co-admin', 'manager', 'editorial', 'editorial-team'], true) => 'manager',
                in_array($rawRole, ['support', 'support-team', 'support-agent'], true) => 'support_agent',
                default => 'admin',
            };

            $defaultAreas = match ($mappedRoleKey) {
                'master_controller' => $allAreas,
                'admin'             => $allAreas,
                'manager'           => ['core_operations', 'content_engine', 'promotion_marketing', 'financial_control', 'users_support'],
                'support_agent'     => ['promotion_marketing', 'users_support'],
            };

            $permMap = [];
            foreach ($defaultAreas as $area) {
                if ($mappedRoleKey === 'support_agent') {
                    $permMap[$area] = ['view', 'create', 'edit', 'manage'];
                } elseif ($mappedRoleKey === 'manager') {
                    $permMap[$area] = ['view', 'create', 'edit', 'approve', 'reject', 'manage', 'export'];
                } else {
                    $permMap[$area] = $allActions;
                }
            }

            $updates = [];
            if (empty($u->staff_code)) {
                $updates['staff_code'] = 'MP-STAFF-' . str_pad((string) $u->id, 4, '0', STR_PAD_LEFT);
            }
            if (empty($u->staff_role_key)) {
                $updates['staff_role_key'] = $mappedRoleKey;
                $updates['is_protected_master'] = ($mappedRoleKey === 'master_controller' && $isPrimary);
            }
            if (empty($u->staff_responsibilities)) {
                $updates['staff_responsibilities'] = json_encode($defaultAreas);
                $updates['staff_permissions'] = json_encode($permMap);
            }

            if (!empty($updates)) {
                DB::table('users')->where('id', $u->id)->update($updates);
            }
        }

        // Seed default Header & Footer Menus ONLY if `navigation_menus` table is empty
        if (DB::table('navigation_menus')->count() === 0) {
            $now = now();
            $headerMenuId = DB::table('navigation_menus')->insertGetId([
                'name'         => 'Main Header Menu',
                'slug'         => 'main-header-menu',
                'location'     => 'header',
                'menu_type'    => 'header',
                'description'  => 'Primary public website top navigation bar',
                'is_active'    => true,
                'is_published' => true,
                'version'      => 1,
                'published_at' => $now,
                'created_at'   => $now,
                'updated_at'   => $now,
            ]);

            $insertItem = function (array $item) use ($now) {
                return DB::table('navigation_menu_items')->insertGetId(array_merge([
                    'target'     => '_self',
                    'is_visible' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $item));
            };

            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'Home',
                'url'                => '/',
                'item_type'          => 'page',
                'icon'               => 'home',
                'sort_order'         => 0,
                'depth'              => 0,
            ]);

            $aboutParentId = $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'About Us',
                'url'                => '/about',
                'item_type'          => 'page',
                'icon'               => 'info',
                'sort_order'         => 1,
                'depth'              => 0,
            ]);
            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => $aboutParentId,
                'label'              => 'Our Story',
                'url'                => '/about#story',
                'item_type'          => 'custom',
                'icon'               => 'file',
                'sort_order'         => 0,
                'depth'              => 1,
            ]);
            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => $aboutParentId,
                'label'              => 'Our Partners',
                'url'                => '/our-teams',
                'item_type'          => 'page',
                'icon'               => 'users',
                'sort_order'         => 1,
                'depth'              => 1,
            ]);

            $dealsParentId = $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'Deals',
                'url'                => '/dashboard/deals',
                'item_type'          => 'custom',
                'icon'               => 'deals',
                'sort_order'         => 2,
                'depth'              => 0,
            ]);
            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => $dealsParentId,
                'label'              => 'Charge Calculator',
                'url'                => '/charge-calculator',
                'item_type'          => 'page',
                'icon'               => 'calculator',
                'sort_order'         => 0,
                'depth'              => 1,
            ]);

            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'Blog',
                'url'                => '/blog',
                'item_type'          => 'page',
                'icon'               => 'book',
                'sort_order'         => 3,
                'depth'              => 0,
            ]);

            $supportParentId = $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'Support',
                'url'                => '/faq',
                'item_type'          => 'page',
                'icon'               => 'support',
                'sort_order'         => 4,
                'depth'              => 0,
            ]);
            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => $supportParentId,
                'label'              => 'FAQ & Guides',
                'url'                => '/faq',
                'item_type'          => 'page',
                'icon'               => 'book',
                'sort_order'         => 0,
                'depth'              => 1,
            ]);

            $insertItem([
                'navigation_menu_id' => $headerMenuId,
                'parent_id'          => null,
                'label'              => 'Contact Us',
                'url'                => '/contact',
                'item_type'          => 'page',
                'icon'               => 'mail',
                'sort_order'         => 5,
                'depth'              => 0,
            ]);

            // Default Footer Menu
            $footerMenuId = DB::table('navigation_menus')->insertGetId([
                'name'         => 'Main Footer Menu',
                'slug'         => 'main-footer-menu',
                'location'     => 'footer',
                'menu_type'    => 'footer',
                'description'  => 'Primary public website footer legal and quick links',
                'is_active'    => true,
                'is_published' => true,
                'version'      => 1,
                'published_at' => $now,
                'created_at'   => $now,
                'updated_at'   => $now,
            ]);

            foreach ([
                ['label' => 'Privacy Policy', 'url' => '/privacy-policy'],
                ['label' => 'Terms & Conditions', 'url' => '/terms-and-conditions'],
                ['label' => 'Cookie Policies', 'url' => '/cookies'],
                ['label' => 'Trade Licenses', 'url' => '/documents'],
                ['label' => 'Contact Us', 'url' => '/contact'],
            ] as $idx => $fItem) {
                $insertItem([
                    'navigation_menu_id' => $footerMenuId,
                    'parent_id'          => null,
                    'label'              => $fItem['label'],
                    'url'                => $fItem['url'],
                    'item_type'          => 'page',
                    'icon'               => 'file',
                    'sort_order'         => $idx,
                    'depth'              => 0,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('navigation_menu_items');
        Schema::dropIfExists('navigation_menus');
        Schema::dropIfExists('staff_sessions');
        Schema::dropIfExists('staff_activity_logs');

        Schema::table('users', function (Blueprint $table) {
            $cols = [
                'staff_created_by',
                'last_login_ip',
                'last_login_at',
                'session_invalidated_at',
                'token_version',
                'staff_permissions',
                'staff_responsibilities',
                'is_protected_master',
                'staff_role_key',
                'staff_code',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('users', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
