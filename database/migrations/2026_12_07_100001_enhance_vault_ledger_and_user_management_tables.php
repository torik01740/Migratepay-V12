<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('payment_gateways')) {
            Schema::table('payment_gateways', function (Blueprint $table) {
                if (!Schema::hasColumn('payment_gateways', 'type')) {
                    $table->string('type', 40)->default('manual_mobile')->after('slug');
                }
                if (!Schema::hasColumn('payment_gateways', 'description')) {
                    $table->text('description')->nullable()->after('type');
                }
                if (!Schema::hasColumn('payment_gateways', 'logo_url')) {
                    $table->string('logo_url', 500)->nullable()->after('icon');
                }
                if (!Schema::hasColumn('payment_gateways', 'qr_image_url')) {
                    $table->string('qr_image_url', 500)->nullable()->after('logo_url');
                }
                if (!Schema::hasColumn('payment_gateways', 'status')) {
                    $table->string('status', 30)->default('active')->after('is_active');
                }
                if (!Schema::hasColumn('payment_gateways', 'maintenance_message')) {
                    $table->string('maintenance_message', 500)->nullable()->after('status');
                }
                if (!Schema::hasColumn('payment_gateways', 'display_order')) {
                    $table->integer('display_order')->default(10)->after('maintenance_message');
                }
                if (!Schema::hasColumn('payment_gateways', 'min_deposit')) {
                    $table->decimal('min_deposit', 15, 2)->default(10.00)->after('display_order');
                }
                if (!Schema::hasColumn('payment_gateways', 'max_deposit')) {
                    $table->decimal('max_deposit', 15, 2)->default(500000.00)->after('min_deposit');
                }
                if (!Schema::hasColumn('payment_gateways', 'account_number')) {
                    $table->string('account_number', 150)->nullable()->after('max_deposit');
                }
                if (!Schema::hasColumn('payment_gateways', 'bank_name')) {
                    $table->string('bank_name', 150)->nullable()->after('account_number');
                }
                if (!Schema::hasColumn('payment_gateways', 'account_name')) {
                    $table->string('account_name', 150)->nullable()->after('bank_name');
                }
                if (!Schema::hasColumn('payment_gateways', 'branch_name')) {
                    $table->string('branch_name', 150)->nullable()->after('account_name');
                }
                if (!Schema::hasColumn('payment_gateways', 'routing_number')) {
                    $table->string('routing_number', 100)->nullable()->after('branch_name');
                }
                if (!Schema::hasColumn('payment_gateways', 'supported_user_groups')) {
                    $table->json('supported_user_groups')->nullable()->after('instructions');
                }
                if (!Schema::hasColumn('payment_gateways', 'language_instructions')) {
                    $table->json('language_instructions')->nullable()->after('supported_user_groups');
                }
                if (!Schema::hasColumn('payment_gateways', 'confirmation_message')) {
                    $table->string('confirmation_message', 500)->nullable()->after('language_instructions');
                }
                if (!Schema::hasColumn('payment_gateways', 'config')) {
                    $table->json('config')->nullable()->after('confirmation_message');
                }
                if (!Schema::hasColumn('payment_gateways', 'last_connection_status')) {
                    $table->string('last_connection_status', 60)->nullable()->after('sandbox_mode');
                }
                if (!Schema::hasColumn('payment_gateways', 'last_tested_at')) {
                    $table->timestamp('last_tested_at')->nullable()->after('last_connection_status');
                }
                if (!Schema::hasColumn('payment_gateways', 'last_successful_tx_at')) {
                    $table->timestamp('last_successful_tx_at')->nullable()->after('last_tested_at');
                }
                if (!Schema::hasColumn('payment_gateways', 'integration_logs')) {
                    $table->json('integration_logs')->nullable()->after('last_successful_tx_at');
                }
                if (!Schema::hasColumn('payment_gateways', 'deleted_at')) {
                    $table->softDeletes();
                }
            });
        }

        if (Schema::hasTable('deposits')) {
            Schema::table('deposits', function (Blueprint $table) {
                if (!Schema::hasColumn('deposits', 'gateway_id')) {
                    $table->unsignedBigInteger('gateway_id')->nullable()->after('user_id');
                    $table->index('gateway_id');
                }
                if (!Schema::hasColumn('deposits', 'fee')) {
                    $table->decimal('fee', 15, 2)->default(0.00)->after('amount');
                }
                if (!Schema::hasColumn('deposits', 'net_amount')) {
                    $table->decimal('net_amount', 15, 2)->nullable()->after('fee');
                }
                if (!Schema::hasColumn('deposits', 'transaction_ref')) {
                    $table->string('transaction_ref', 120)->nullable()->after('gateway');
                    $table->index('transaction_ref');
                }
            });
        }

        if (!Schema::hasTable('platform_expenses')) {
            Schema::create('platform_expenses', function (Blueprint $table) {
                $table->id();
                $table->string('expense_ref', 50)->unique();
                $table->string('title');
                $table->string('category', 60)->default('operational');
                $table->decimal('amount', 15, 2);
                $table->date('expense_date');
                $table->text('description')->nullable();
                $table->string('receipt_path', 500)->nullable();
                $table->text('internal_notes')->nullable();
                $table->string('status', 30)->default('posted'); // posted | reversed
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('reversed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('reversed_at')->nullable();
                $table->string('reversal_reason', 500)->nullable();
                $table->timestamps();

                $table->index(['category', 'expense_date']);
                $table->index('status');
            });
        }

        if (!Schema::hasTable('user_admin_notes')) {
            Schema::create('user_admin_notes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
                $table->text('note');
                $table->timestamps();

                $table->index(['user_id', 'created_at']);
            });
        }

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'last_login_at')) {
                    $table->timestamp('last_login_at')->nullable()->after('remember_token');
                }
                if (!Schema::hasColumn('users', 'last_login_ip')) {
                    $table->string('last_login_ip', 64)->nullable()->after('last_login_at');
                }
                if (!Schema::hasColumn('users', 'suspended_at')) {
                    $table->timestamp('suspended_at')->nullable()->after('status');
                }
                if (!Schema::hasColumn('users', 'suspension_reason')) {
                    $table->string('suspension_reason', 500)->nullable()->after('suspended_at');
                }
                if (!Schema::hasColumn('users', 'banned_at')) {
                    $table->timestamp('banned_at')->nullable()->after('suspension_reason');
                }
                if (!Schema::hasColumn('users', 'ban_reason')) {
                    $table->string('ban_reason', 500)->nullable()->after('banned_at');
                }
            });
        }

        // Seed starter gateways only when payment_gateways table is empty (non-destructive)
        if (Schema::hasTable('payment_gateways') && DB::table('payment_gateways')->count() === 0) {
            $now = now();
            $starterGateways = [
                [
                    'name'                  => 'bKash Merchant Gateway',
                    'slug'                  => 'bkash',
                    'type'                  => 'manual_mobile',
                    'description'           => 'Accept payments via bKash mobile banking.',
                    'icon'                  => 'bkash',
                    'logo_url'              => '/assets/images/bKash logo.jpg',
                    'qr_image_url'          => null,
                    'currency'              => 'BDT',
                    'instructions'          => 'Send Money or Merchant Payment to our verified bKash number and submit your TrxID with payment screenshot.',
                    'fee_percentage'        => 0.00,
                    'fee_fixed'             => 0.00,
                    'is_active'             => true,
                    'status'                => 'active',
                    'display_order'         => 1,
                    'min_deposit'           => 50.00,
                    'max_deposit'           => 250000.00,
                    'account_number'        => '01700-000000',
                    'account_name'          => 'MigratePay Merchant',
                    'bank_name'             => null,
                    'branch_name'           => null,
                    'routing_number'        => null,
                    'confirmation_message'  => 'Your bKash deposit request has been logged and queued for fast admin verification.',
                    'sandbox_mode'          => false,
                    'config'                => json_encode(['qr_mode' => 'manual']),
                    'created_at'            => $now,
                    'updated_at'            => $now,
                ],
                [
                    'name'                  => 'Nagad Merchant Gateway',
                    'slug'                  => 'nagad',
                    'type'                  => 'manual_mobile',
                    'description'           => 'Accept payments via Nagad mobile banking.',
                    'icon'                  => 'nagad',
                    'logo_url'              => '/assets/images/nagad logo.png',
                    'qr_image_url'          => null,
                    'currency'              => 'BDT',
                    'instructions'          => 'Transfer funds to our verified Nagad Merchant wallet and upload the confirmation TrxID.',
                    'fee_percentage'        => 0.00,
                    'fee_fixed'             => 0.00,
                    'is_active'             => true,
                    'status'                => 'active',
                    'display_order'         => 2,
                    'min_deposit'           => 50.00,
                    'max_deposit'           => 250000.00,
                    'account_number'        => '01800-000000',
                    'account_name'          => 'MigratePay Merchant',
                    'bank_name'             => null,
                    'branch_name'           => null,
                    'routing_number'        => null,
                    'confirmation_message'  => 'Your Nagad deposit request is pending verification.',
                    'sandbox_mode'          => false,
                    'config'                => json_encode(['qr_mode' => 'manual']),
                    'created_at'            => $now,
                    'updated_at'            => $now,
                ],
                [
                    'name'                  => 'Corporate Bank Transfer',
                    'slug'                  => 'bank_transfer',
                    'type'                  => 'bank_transfer',
                    'description'           => 'Deposit directly to our corporate bank account.',
                    'icon'                  => 'bank',
                    'logo_url'              => null,
                    'qr_image_url'          => null,
                    'currency'              => 'BDT',
                    'instructions'          => 'Deposit directly via NPSB, BEFTN, or RTGS to our corporate settlement account and upload the slip.',
                    'fee_percentage'        => 0.00,
                    'fee_fixed'             => 0.00,
                    'is_active'             => true,
                    'status'                => 'active',
                    'display_order'         => 3,
                    'min_deposit'           => 500.00,
                    'max_deposit'           => 5000000.00,
                    'account_number'        => '1102938475001',
                    'bank_name'             => 'The City Bank PLC',
                    'account_name'          => 'MigratePay Technologies Ltd',
                    'branch_name'           => 'Gulshan Corporate Branch',
                    'routing_number'        => '22527234',
                    'confirmation_message'  => 'Bank transfer slip submitted for reconciliation.',
                    'sandbox_mode'          => false,
                    'config'                => json_encode(['qr_mode' => 'manual']),
                    'created_at'            => $now,
                    'updated_at'            => $now,
                ],
                [
                    'name'                  => 'Bangla QR',
                    'slug'                  => 'bangla_qr',
                    'type'                  => 'qr_payment',
                    'description'           => 'Pay with any Bangla QR supported app.',
                    'icon'                  => 'qr',
                    'logo_url'              => null,
                    'qr_image_url'          => null,
                    'currency'              => 'BDT',
                    'instructions'          => 'Scan our Bangla QR using any participating bank or MFS app, complete transfer, and submit reference.',
                    'fee_percentage'        => 0.00,
                    'fee_fixed'             => 0.00,
                    'is_active'             => true,
                    'status'                => 'active',
                    'display_order'         => 4,
                    'min_deposit'           => 20.00,
                    'max_deposit'           => 100000.00,
                    'account_number'        => 'BQR-MIGRATEPAY-01',
                    'account_name'          => 'MigratePay Bangla QR',
                    'bank_name'             => null,
                    'branch_name'           => null,
                    'routing_number'        => null,
                    'confirmation_message'  => 'QR payment submitted and queued for verification.',
                    'sandbox_mode'          => false,
                    'config'                => json_encode(['qr_mode' => 'manual']),
                    'created_at'            => $now,
                    'updated_at'            => $now,
                ],
                [
                    'name'                  => 'SSLCommerz Payment Gateway',
                    'slug'                  => 'sslcommerz',
                    'type'                  => 'automated_api',
                    'description'           => 'Secure online payments via SSLCommerz (Cards, Mobile Banking, Net Banking).',
                    'icon'                  => 'sslcommerz',
                    'logo_url'              => null,
                    'qr_image_url'          => null,
                    'currency'              => 'BDT',
                    'instructions'          => 'You will be securely redirected to SSLCommerz to complete instant verified wallet funding.',
                    'fee_percentage'        => 2.50,
                    'fee_fixed'             => 0.00,
                    'is_active'             => false,
                    'status'                => 'inactive',
                    'display_order'         => 5,
                    'min_deposit'           => 50.00,
                    'max_deposit'           => 500000.00,
                    'account_number'        => null,
                    'account_name'          => null,
                    'bank_name'             => null,
                    'branch_name'           => null,
                    'routing_number'        => null,
                    'confirmation_message'  => 'Payment verified by SSLCommerz server.',
                    'sandbox_mode'          => true,
                    'config'                => json_encode([
                        'success_url' => url('/api/payments/callback/sslcommerz'),
                        'fail_url'    => url('/dashboard/deposit?payment=failed'),
                        'cancel_url'  => url('/dashboard/deposit?payment=cancelled'),
                        'ipn_url'     => url('/api/payments/webhook/sslcommerz'),
                    ]),
                    'created_at'            => $now,
                    'updated_at'            => $now,
                ],
            ];
            foreach ($starterGateways as $row) {
                DB::table('payment_gateways')->insert($row);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('user_admin_notes');
        Schema::dropIfExists('platform_expenses');
    }
};
