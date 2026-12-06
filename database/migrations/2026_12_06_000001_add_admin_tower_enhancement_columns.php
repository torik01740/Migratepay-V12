<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('categories')) {
            Schema::table('categories', function (Blueprint $table) {
                if (!Schema::hasColumn('categories', 'icon')) {
                    $table->string('icon', 100)->nullable()->after('description');
                }
            });
        }

        if (Schema::hasTable('deposits')) {
            Schema::table('deposits', function (Blueprint $table) {
                if (!Schema::hasColumn('deposits', 'decision_message')) {
                    $table->text('decision_message')->nullable()->after('admin_note');
                }
                if (!Schema::hasColumn('deposits', 'history')) {
                    $table->json('history')->nullable()->after('decision_message');
                }
            });
        }

        if (Schema::hasTable('withdrawal_requests')) {
            Schema::table('withdrawal_requests', function (Blueprint $table) {
                if (!Schema::hasColumn('withdrawal_requests', 'payout_reference')) {
                    $table->string('payout_reference', 120)->nullable()->after('admin_note');
                }
                if (!Schema::hasColumn('withdrawal_requests', 'decision_message')) {
                    $table->text('decision_message')->nullable()->after('payout_reference');
                }
                if (!Schema::hasColumn('withdrawal_requests', 'verification_checklist')) {
                    $table->json('verification_checklist')->nullable()->after('decision_message');
                }
                if (!Schema::hasColumn('withdrawal_requests', 'history')) {
                    $table->json('history')->nullable()->after('verification_checklist');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('categories') && Schema::hasColumn('categories', 'icon')) {
            Schema::table('categories', function (Blueprint $table) {
                $table->dropColumn('icon');
            });
        }

        if (Schema::hasTable('deposits')) {
            Schema::table('deposits', function (Blueprint $table) {
                foreach (['decision_message', 'history'] as $col) {
                    if (Schema::hasColumn('deposits', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('withdrawal_requests')) {
            Schema::table('withdrawal_requests', function (Blueprint $table) {
                foreach (['payout_reference', 'decision_message', 'verification_checklist', 'history'] as $col) {
                    if (Schema::hasColumn('withdrawal_requests', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
