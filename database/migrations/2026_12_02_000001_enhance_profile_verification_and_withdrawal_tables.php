<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'display_name')) {
                    $table->string('display_name', 255)->nullable()->after('name');
                }
                if (!Schema::hasColumn('users', 'country')) {
                    $table->string('country', 100)->nullable()->after('location');
                }
                if (!Schema::hasColumn('users', 'city')) {
                    $table->string('city', 100)->nullable()->after('country');
                }
                if (!Schema::hasColumn('users', 'pending_email')) {
                    $table->string('pending_email', 255)->nullable()->after('email');
                }
                if (!Schema::hasColumn('users', 'email_verification_code')) {
                    $table->string('email_verification_code', 100)->nullable()->after('pending_email');
                }
                if (!Schema::hasColumn('users', 'email_verification_expires_at')) {
                    $table->timestamp('email_verification_expires_at')->nullable()->after('email_verification_code');
                }
                if (!Schema::hasColumn('users', 'pending_phone')) {
                    $table->string('pending_phone', 50)->nullable()->after('phone');
                }
                if (!Schema::hasColumn('users', 'phone_verified_at')) {
                    $table->timestamp('phone_verified_at')->nullable()->after('pending_phone');
                }
                if (!Schema::hasColumn('users', 'phone_verification_code')) {
                    $table->string('phone_verification_code', 100)->nullable()->after('phone_verified_at');
                }
                if (!Schema::hasColumn('users', 'phone_verification_expires_at')) {
                    $table->timestamp('phone_verification_expires_at')->nullable()->after('phone_verification_code');
                }
                if (!Schema::hasColumn('users', 'verification_note')) {
                    $table->text('verification_note')->nullable()->after('rejection_reason');
                }
                if (!Schema::hasColumn('users', 'verification_history')) {
                    $table->text('verification_history')->nullable()->after('verification_note');
                }
            });

            if (Schema::hasColumn('users', 'certifications')) {
                Schema::table('users', function (Blueprint $table) {
                    $table->text('certifications')->nullable()->change();
                });
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                $cols = [
                    'display_name',
                    'country',
                    'city',
                    'pending_email',
                    'email_verification_code',
                    'email_verification_expires_at',
                    'pending_phone',
                    'phone_verified_at',
                    'phone_verification_code',
                    'phone_verification_expires_at',
                    'verification_note',
                    'verification_history',
                ];
                foreach ($cols as $col) {
                    if (Schema::hasColumn('users', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
