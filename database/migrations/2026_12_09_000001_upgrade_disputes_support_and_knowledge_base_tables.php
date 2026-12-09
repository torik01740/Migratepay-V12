<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Enhance reports table to power Disputes & Deals workspace
        if (Schema::hasTable('reports')) {
            Schema::table('reports', function (Blueprint $table) {
                if (!Schema::hasColumn('reports', 'dispute_code')) {
                    $table->string('dispute_code', 40)->nullable()->unique()->after('id');
                }
                if (!Schema::hasColumn('reports', 'category')) {
                    $table->string('category', 100)->default('Escrow Dispute')->after('reason');
                }
                if (!Schema::hasColumn('reports', 'priority')) {
                    $table->string('priority', 30)->default('normal')->after('category');
                }
                if (!Schema::hasColumn('reports', 'assigned_to')) {
                    $table->foreignId('assigned_to')->nullable()->after('resolved_by')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('reports', 'last_activity_at')) {
                    $table->dateTime('last_activity_at')->nullable()->after('resolved_at');
                }
                if (!Schema::hasColumn('reports', 'evidence_requested_at')) {
                    $table->dateTime('evidence_requested_at')->nullable()->after('last_activity_at');
                }
                if (!Schema::hasColumn('reports', 'evidence_requested_from')) {
                    $table->string('evidence_requested_from', 30)->nullable()->after('evidence_requested_at');
                }
                if (!Schema::hasColumn('reports', 'escalated_at')) {
                    $table->dateTime('escalated_at')->nullable()->after('evidence_requested_from');
                }
                if (!Schema::hasColumn('reports', 'closed_at')) {
                    $table->dateTime('closed_at')->nullable()->after('escalated_at');
                }
                if (!Schema::hasColumn('reports', 'closed_by')) {
                    $table->foreignId('closed_by')->nullable()->after('closed_at')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('reports', 'last_status_note')) {
                    $table->text('last_status_note')->nullable()->after('closed_by');
                }
            });

            // Backfill dispute_code & last_activity_at safely for existing reports
            $existingReports = DB::table('reports')->whereNull('dispute_code')->get(['id', 'updated_at', 'created_at']);
            foreach ($existingReports as $r) {
                DB::table('reports')->where('id', $r->id)->update([
                    'dispute_code'     => 'DSP-' . str_pad((string) $r->id, 4, '0', STR_PAD_LEFT),
                    'last_activity_at' => $r->updated_at ?? $r->created_at ?? now(),
                ]);
            }
        }

        // 2. Dispute conversation messages & private internal notes + attachments
        if (!Schema::hasTable('dispute_messages')) {
            Schema::create('dispute_messages', function (Blueprint $table) {
                $table->id();
                $table->foreignId('report_id')->constrained('reports')->cascadeOnDelete();
                $table->foreignId('deal_id')->constrained('deals')->cascadeOnDelete();
                $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('sender_role', 30)->default('buyer'); // buyer | seller | admin | system
                $table->text('message');
                $table->boolean('is_internal_note')->default(false);
                $table->json('attachments')->nullable();
                $table->dateTime('read_by_buyer_at')->nullable();
                $table->dateTime('read_by_seller_at')->nullable();
                $table->dateTime('read_by_admin_at')->nullable();
                $table->timestamps();

                $table->index(['report_id', 'is_internal_note']);
                $table->index('deal_id');
            });
        }

        // 3. Dispute audit & activity history
        if (!Schema::hasTable('dispute_activity_logs')) {
            Schema::create('dispute_activity_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('report_id')->constrained('reports')->cascadeOnDelete();
                $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('action', 60);
                $table->string('from_value', 120)->nullable();
                $table->string('to_value', 120)->nullable();
                $table->text('details')->nullable();
                $table->timestamps();

                $table->index(['report_id', 'created_at']);
            });
        }

        // 4. Knowledge Base Categories
        if (!Schema::hasTable('kb_categories')) {
            Schema::create('kb_categories', function (Blueprint $table) {
                $table->id();
                $table->string('name', 100)->unique();
                $table->string('slug', 120)->unique();
                $table->string('icon', 60)->default('file');
                $table->string('description', 500)->nullable();
                $table->integer('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });

            $defaultCats = [
                ['name' => 'Payments', 'slug' => 'payments', 'icon' => 'credit-card', 'description' => 'Payment gateways, checkout, and fee processing.', 'sort_order' => 1],
                ['name' => 'Wallet', 'slug' => 'wallet', 'icon' => 'wallet', 'description' => 'Wallet balance, escrow holds, and ledger statements.', 'sort_order' => 2],
                ['name' => 'Deals', 'slug' => 'deals', 'icon' => 'deals', 'description' => 'Creating deals, deliverables, releases, and disputes.', 'sort_order' => 3],
                ['name' => 'Account', 'slug' => 'account', 'icon' => 'user', 'description' => 'Profile settings, login, and account preferences.', 'sort_order' => 4],
                ['name' => 'Verification', 'slug' => 'verification', 'icon' => 'verified', 'description' => 'KYC identity verification and limits.', 'sort_order' => 5],
                ['name' => 'Security', 'slug' => 'security', 'icon' => 'shield', 'description' => 'Two-factor authentication, passwords, and safety.', 'sort_order' => 6],
                ['name' => 'Withdrawals', 'slug' => 'withdrawals', 'icon' => 'withdrawal', 'description' => 'Payout methods, withdrawal timelines, and fees.', 'sort_order' => 7],
                ['name' => 'Deposits', 'slug' => 'deposits', 'icon' => 'deposit', 'description' => 'Adding funds via bKash, Nagad, Bank, or SSLCommerz.', 'sort_order' => 8],
                ['name' => 'Others', 'slug' => 'others', 'icon' => 'help', 'description' => 'General platform guidelines and policies.', 'sort_order' => 9],
            ];
            foreach ($defaultCats as $cat) {
                DB::table('kb_categories')->insert(array_merge($cat, [
                    'is_active'  => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]));
            }
        }

        // 5. Enhance ai_knowledge_bases for full Knowledge Base Management + Analytics
        if (Schema::hasTable('ai_knowledge_bases')) {
            Schema::table('ai_knowledge_bases', function (Blueprint $table) {
                if (!Schema::hasColumn('ai_knowledge_bases', 'slug')) {
                    $table->string('slug', 180)->nullable()->unique()->after('id');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'kb_category_id')) {
                    $table->foreignId('kb_category_id')->nullable()->after('category')->constrained('kb_categories')->nullOnDelete();
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'excerpt')) {
                    $table->text('excerpt')->nullable()->after('answer');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'featured_image')) {
                    $table->string('featured_image', 500)->nullable()->after('excerpt');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'is_featured')) {
                    $table->boolean('is_featured')->default(false)->after('status');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'sort_order')) {
                    $table->integer('sort_order')->default(0)->after('is_featured');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'views_count')) {
                    $table->unsignedBigInteger('views_count')->default(0)->after('sort_order');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'search_hits')) {
                    $table->unsignedBigInteger('search_hits')->default(0)->after('views_count');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'helpful_count')) {
                    $table->unsignedInteger('helpful_count')->default(0)->after('search_hits');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'not_helpful_count')) {
                    $table->unsignedInteger('not_helpful_count')->default(0)->after('helpful_count');
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'created_by')) {
                    $table->foreignId('created_by')->nullable()->after('not_helpful_count')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('ai_knowledge_bases', 'updated_by')) {
                    $table->foreignId('updated_by')->nullable()->after('created_by')->constrained('users')->nullOnDelete();
                }
            });

            // Backfill slug and kb_category_id safely for existing KB items
            $catsByName = DB::table('kb_categories')->pluck('id', 'name')->toArray();
            $existingKbs = DB::table('ai_knowledge_bases')->get(['id', 'question', 'category', 'slug', 'kb_category_id']);
            foreach ($existingKbs as $kb) {
                $updates = [];
                if (empty($kb->slug)) {
                    $base = Str::slug(Str::limit((string) $kb->question, 80, '')) ?: 'article';
                    $updates['slug'] = $base . '-' . $kb->id;
                }
                if (empty($kb->kb_category_id) && !empty($kb->category)) {
                    $matchedId = $catsByName[$kb->category] ?? null;
                    if (!$matchedId) {
                        $catSlug = Str::slug($kb->category) ?: 'cat-' . $kb->id;
                        $existingBySlug = DB::table('kb_categories')->where('slug', $catSlug)->first();
                        if ($existingBySlug) {
                            $matchedId = $existingBySlug->id;
                        } else {
                            $matchedId = DB::table('kb_categories')->insertGetId([
                                'name'       => $kb->category,
                                'slug'       => $catSlug,
                                'icon'       => 'file',
                                'sort_order' => 50,
                                'is_active'  => true,
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                            $catsByName[$kb->category] = $matchedId;
                        }
                    }
                    $updates['kb_category_id'] = $matchedId;
                }
                if (!empty($updates)) {
                    DB::table('ai_knowledge_bases')->where('id', $kb->id)->update($updates);
                }
            }
        }

        // 6. KB Article Feedback tracking
        if (!Schema::hasTable('kb_article_feedback')) {
            Schema::create('kb_article_feedback', function (Blueprint $table) {
                $table->id();
                $table->foreignId('article_id')->constrained('ai_knowledge_bases')->cascadeOnDelete();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('voter_token', 100)->nullable();
                $table->boolean('is_helpful');
                $table->timestamps();

                $table->index(['article_id', 'user_id']);
            });
        }

        // 7. Enhance Support Tickets & Messages for enterprise Support Queue
        if (Schema::hasTable('support_tickets')) {
            Schema::table('support_tickets', function (Blueprint $table) {
                if (!Schema::hasColumn('support_tickets', 'category')) {
                    $table->string('category', 100)->default('General')->after('subject');
                }
                if (!Schema::hasColumn('support_tickets', 'assigned_to')) {
                    $table->foreignId('assigned_to')->nullable()->after('closed_by')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('support_tickets', 'last_reply_at')) {
                    $table->dateTime('last_reply_at')->nullable()->after('source');
                }
                if (!Schema::hasColumn('support_tickets', 'last_replied_by')) {
                    $table->string('last_replied_by', 60)->nullable()->after('last_reply_at');
                }
                if (!Schema::hasColumn('support_tickets', 'first_admin_reply_at')) {
                    $table->dateTime('first_admin_reply_at')->nullable()->after('last_replied_by');
                }
            });

            DB::table('support_tickets')->whereNull('last_reply_at')->update([
                'last_reply_at' => DB::raw('updated_at'),
            ]);
        }

        if (Schema::hasTable('support_ticket_messages')) {
            Schema::table('support_ticket_messages', function (Blueprint $table) {
                if (!Schema::hasColumn('support_ticket_messages', 'is_internal_note')) {
                    $table->boolean('is_internal_note')->default(false)->after('message');
                }
                if (!Schema::hasColumn('support_ticket_messages', 'attachment_name')) {
                    $table->string('attachment_name', 255)->nullable()->after('attachment_path');
                }
                if (!Schema::hasColumn('support_ticket_messages', 'attachment_mime')) {
                    $table->string('attachment_mime', 120)->nullable()->after('attachment_name');
                }
                if (!Schema::hasColumn('support_ticket_messages', 'attachment_size')) {
                    $table->unsignedBigInteger('attachment_size')->nullable()->after('attachment_mime');
                }
                if (!Schema::hasColumn('support_ticket_messages', 'attachments')) {
                    $table->json('attachments')->nullable()->after('attachment_size');
                }
            });
        }

        if (!Schema::hasTable('support_ticket_logs')) {
            Schema::create('support_ticket_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('support_ticket_id')->constrained('support_tickets')->cascadeOnDelete();
                $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('action', 60);
                $table->string('from_value', 120)->nullable();
                $table->string('to_value', 120)->nullable();
                $table->text('details')->nullable();
                $table->timestamps();

                $table->index(['support_ticket_id', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('support_ticket_logs');
        Schema::dropIfExists('kb_article_feedback');
        Schema::dropIfExists('dispute_activity_logs');
        Schema::dropIfExists('dispute_messages');

        if (Schema::hasTable('support_ticket_messages')) {
            Schema::table('support_ticket_messages', function (Blueprint $table) {
                foreach (['is_internal_note', 'attachment_name', 'attachment_mime', 'attachment_size', 'attachments'] as $col) {
                    if (Schema::hasColumn('support_ticket_messages', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('support_tickets')) {
            Schema::table('support_tickets', function (Blueprint $table) {
                if (Schema::hasColumn('support_tickets', 'assigned_to')) {
                    $table->dropConstrainedForeignId('assigned_to');
                }
                foreach (['category', 'last_reply_at', 'last_replied_by', 'first_admin_reply_at'] as $col) {
                    if (Schema::hasColumn('support_tickets', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('ai_knowledge_bases')) {
            Schema::table('ai_knowledge_bases', function (Blueprint $table) {
                foreach (['kb_category_id', 'created_by', 'updated_by'] as $fk) {
                    if (Schema::hasColumn('ai_knowledge_bases', $fk)) {
                        $table->dropConstrainedForeignId($fk);
                    }
                }
                foreach (['slug', 'excerpt', 'featured_image', 'is_featured', 'sort_order', 'views_count', 'search_hits', 'helpful_count', 'not_helpful_count'] as $col) {
                    if (Schema::hasColumn('ai_knowledge_bases', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('kb_categories');

        if (Schema::hasTable('reports')) {
            Schema::table('reports', function (Blueprint $table) {
                foreach (['assigned_to', 'closed_by'] as $fk) {
                    if (Schema::hasColumn('reports', $fk)) {
                        $table->dropConstrainedForeignId($fk);
                    }
                }
                foreach (['dispute_code', 'category', 'priority', 'last_activity_at', 'evidence_requested_at', 'evidence_requested_from', 'escalated_at', 'closed_at', 'last_status_note'] as $col) {
                    if (Schema::hasColumn('reports', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
