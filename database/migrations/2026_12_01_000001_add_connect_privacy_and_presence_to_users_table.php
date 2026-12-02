<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'show_email_publicly')) {
                $table->boolean('show_email_publicly')->default(false)->after('email');
            }
            if (!Schema::hasColumn('users', 'show_online_status')) {
                $table->boolean('show_online_status')->default(true)->after('show_email_publicly');
            }
            if (!Schema::hasColumn('users', 'last_seen_at')) {
                $table->timestamp('last_seen_at')->nullable()->after('show_online_status');
                $table->index('last_seen_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'last_seen_at')) {
                $table->dropIndex(['last_seen_at']);
                $table->dropColumn('last_seen_at');
            }
            if (Schema::hasColumn('users', 'show_online_status')) {
                $table->dropColumn('show_online_status');
            }
            if (Schema::hasColumn('users', 'show_email_publicly')) {
                $table->dropColumn('show_email_publicly');
            }
        });
    }
};
