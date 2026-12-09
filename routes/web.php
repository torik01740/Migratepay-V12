<?php

use App\Http\Controllers\Admin\AdminFinancialController;
use App\Http\Controllers\Admin\AdminDisputeController;
use App\Http\Controllers\Admin\AdminNavigationMenuController;
use App\Http\Controllers\Admin\AdminStaffController;
use App\Http\Controllers\Admin\AiAdminController;
use App\Http\Controllers\Admin\AnalyticsController;
use App\Http\Controllers\Admin\BannerController;
use App\Http\Controllers\Admin\BroadcastController;
use App\Http\Controllers\Admin\CommissionController;
use App\Http\Controllers\Admin\ConnectAdminController;
use App\Http\Controllers\Admin\KnowledgeBaseController;
use App\Http\Controllers\Admin\MediaController;
use App\Http\Controllers\Admin\SecurityPolicyController;
use App\Http\Controllers\AiSupportController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\CmsBlogController;
use App\Http\Controllers\ConnectController;
use App\Http\Controllers\CouponController;
use App\Http\Controllers\DealController;
use App\Http\Controllers\DepositController;
use App\Http\Controllers\FileAccessController;
use App\Http\Controllers\MfaController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PaymentGatewayController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PublicProfileController;
use App\Http\Controllers\ReviewController;
use App\Http\Controllers\SupportTicketController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\LedgerController;
use App\Http\Controllers\WithdrawalController;
use Illuminate\Support\Facades\Route;

// ── Public Marketing Pages ────────────────────────────────────────────────────
Route::get('/', function () {
    $homepageBanners = BannerController::resolveHomepageSlots();
    $activeBanner = $homepageBanners['above_header'] ?? null;
    return view('welcome', compact('activeBanner', 'homepageBanners'));
})->name('home');

Route::get('/about', fn () => view('pages.about'))->name('about');
Route::get('/how-it-works', fn () => redirect('/#how-it-works'))->name('how-it-works');
Route::get('/contact', fn () => view('pages.contact'))->name('contact');
Route::get('/privacy-policy', fn () => view('pages.privacy'))->name('privacy');
Route::get('/terms-and-conditions', fn () => view('pages.terms'))->name('terms');
Route::get('/cookies', fn () => view('pages.cookies'))->name('cookies');
Route::get('/faq', fn () => view('pages.faq'))->name('faq');
Route::get('/our-teams', fn () => view('pages.team'))->name('team');
Route::get('/documents', fn () => view('pages.documents'))->name('documents');
Route::get('/blog', fn () => view('pages.blog'))->name('blog');
Route::get('/blog/{slug}', [CmsBlogController::class, 'publicBlogPage'])->name('blog.show');
Route::get('/media-vault/{uuid}', [MediaController::class, 'serveFile'])->name('media.serve');
Route::get('/gallery', fn () => view('pages.gallery'))->name('gallery');
Route::get('/charge-calculator', fn () => view('pages.calculator'))->name('calculator');
Route::get('/calculator', fn () => redirect('/charge-calculator'));

// Authentication Screen (Web)
Route::get('/auth', function () {
    if (auth()->check()) {
        return redirect(auth()->user()->isStaff() ? '/faitor' : '/dashboard');
    }
    return view('auth');
})->name('auth');

Route::get('/login', fn () => redirect('/auth'))->name('login');
Route::get('/register', fn () => redirect('/auth?tab=register'))->name('register');

// Protected Dashboard Gateways (Phase 6 React 19 + Chakra UI 3 Shell)
Route::get('/dashboard/{any?}', function () {
    if (!auth()->check()) {
        return redirect('/auth');
    }
    $user = auth()->user();
    if ($user->isStaff()) {
        return redirect('/faitor');
    }
    return view('dashboard', ['authUser' => $user]);
})->where('any', '.*')->name('dashboard');

Route::get('/faitor/{any?}', function () {
    if (!auth()->check() || !auth()->user()->isStaff()) {
        return redirect('/auth?role=admin');
    }
    $user = auth()->user();
    $authUser = $user->toArray();
    $authUser['effective_access'] = \App\Services\StaffAccessService::getEffectiveAccess($user);
    return view('admin', ['authUser' => $authUser]);
})->where('any', '.*')->name('admin.dashboard');


// ─────────────────────────────────────────────────────────────────────────────
// 1. Authentication & Identity Management
// ─────────────────────────────────────────────────────────────────────────────
Route::get('/api/csrf-token', fn () => response()->json(['success' => true, 'csrf_token' => csrf_token()]));
Route::post('/api/register', [AuthController::class, 'register']);
Route::post('/api/check-availability', [AuthController::class, 'checkAvailability']);
Route::post('/api/login', [AuthController::class, 'login']);
Route::post('/api/logout', [AuthController::class, 'logout']);
Route::post('/api/forgot-password', [AuthController::class, 'forgotPassword']);
Route::post('/api/verify-otp', [AuthController::class, 'verifyOtp']);
Route::post('/api/reset-password', [AuthController::class, 'resetPassword']);
Route::post('/api/auth/mfa-verify', [AuthController::class, 'verifyMfa']);

// ─────────────────────────────────────────────────────────────────────────────
// 2. Public API Endpoints (Sanitized, No Secrets Exposed)
// ─────────────────────────────────────────────────────────────────────────────
Route::get('/api/public/categories', [CategoryController::class, 'index']);
Route::get('/api/categories', [CategoryController::class, 'index']);
Route::get('/api/public/gateway-settings', [PaymentGatewayController::class, 'publicSettings']);
Route::get('/api/payment-gateways/public', [PaymentGatewayController::class, 'publicSettings']); // Canonical Alias
Route::get('/api/public/calculate-charge', [DealController::class, 'calculateChargeAPI']);
Route::get('/api/public/banners', [BannerController::class, 'publicIndex']);
Route::post('/api/public/banners/{banner}/track', [BannerController::class, 'publicTrack']);
Route::get('/api/public/cms/{slug}', [CmsBlogController::class, 'publicCms']);
Route::get('/api/public/blog', [CmsBlogController::class, 'publicBlogIndex']);
Route::get('/api/public/blog/{slug}', [CmsBlogController::class, 'publicBlogShow']);
Route::get('/api/public/knowledge-base', [KnowledgeBaseController::class, 'publicIndex']);
Route::get('/api/public/knowledge-base/{slugOrId}', [KnowledgeBaseController::class, 'publicShow']);
Route::post('/api/public/knowledge-base/{id}/feedback', [KnowledgeBaseController::class, 'publicFeedback']);
Route::get('/api/public/navigation-menus', [AdminNavigationMenuController::class, 'publicIndex']);

// Public Profiles
Route::get('/profiles', [PublicProfileController::class, 'index'])->name('profiles.index');
Route::get('/user/{identifier}', [PublicProfileController::class, 'show'])->name('profiles.show');

// AI Chatbot & Human Escalation (SEC-07: Nullable guest attribution)
Route::post('/api/ai/chat', [AiSupportController::class, 'chat']);
Route::post('/api/ai/escalate', [AiSupportController::class, 'escalate']);
Route::post('/api/support-tickets', [SupportTicketController::class, 'store']);

// Public / Customer-facing Counterparty Reviews
Route::get('/api/users/{user}/reviews', [UserController::class, 'reviews']);

// Payment Webhooks and Redirect Callbacks
Route::post('/api/payments/webhook/{gateway}', [PaymentGatewayController::class, 'handleWebhook']);
Route::get('/api/payments/callback/{gateway}', [PaymentGatewayController::class, 'handleCallback']);
Route::get('/payments/checkout/redirect/{ref}', function ($ref) {
    return response()->json(['success' => true, 'payment_reference' => $ref, 'status' => 'checkout_pending']);
})->name('payments.checkout.redirect');

// ─────────────────────────────────────────────────────────────────────────────
// 3. Authenticated Customer API Endpoints
// ─────────────────────────────────────────────────────────────────────────────
Route::middleware('auth')->group(function () {
    // Current user sync & profile
    Route::get('/api/me', [AuthController::class, 'me']);
    Route::get('/api/user/profile', [AuthController::class, 'me']);
    Route::put('/api/profile', [ProfileController::class, 'update']);
    Route::match(['post', 'put'], '/api/user/profile', [ProfileController::class, 'update']);
    Route::get('/api/user/public-profile/{identifier?}', [PublicProfileController::class, 'dashboardPublicProfile']);
    Route::post('/api/change-password', [AuthController::class, 'updatePassword']);
    Route::post('/api/user/change-password', [AuthController::class, 'updatePassword']);
    Route::post('/api/user/request-verification', [AuthController::class, 'requestVerification']);

    // Security settings endpoints (email change, phone change, security overview)
    Route::get('/api/user/security/overview', [ProfileController::class, 'securityOverview']);
    Route::post('/api/user/security/email-change', [ProfileController::class, 'emailChangeRequest']);
    Route::post('/api/user/security/email-verify', [ProfileController::class, 'emailChangeVerify']);
    Route::post('/api/user/security/email-cancel', [ProfileController::class, 'emailChangeCancel']);
    Route::post('/api/user/security/phone-change', [ProfileController::class, 'phoneChangeRequest']);
    Route::post('/api/user/security/phone-verify', [ProfileController::class, 'phoneChangeVerify']);
    Route::post('/api/user/security/phone-cancel', [ProfileController::class, 'phoneChangeCancel']);

    // Two-Factor Authentication (MFA / TOTP)
    Route::get('/api/user/mfa/status', [MfaController::class, 'status']);
    Route::post('/api/user/mfa/setup', [MfaController::class, 'setup']);
    Route::post('/api/user/mfa/confirm', [MfaController::class, 'confirm']);
    Route::post('/api/user/mfa/regenerate-recovery-codes', [MfaController::class, 'regenerateRecoveryCodes']);
    Route::post('/api/user/mfa/disable', [MfaController::class, 'disable']);

    // Authoritative Financial Ledger & PDF Account Statement
    Route::get('/api/ledger', [LedgerController::class, 'index']);
    Route::get('/api/ledger/statement/pdf', [LedgerController::class, 'downloadPdf']);

    // Command Center Dashboard Summary & Global Search
    Route::get('/api/dashboard/summary', [LedgerController::class, 'dashboardSummary']);
    Route::get('/api/dashboard/search', [LedgerController::class, 'globalSearch']);

    // Transactions History
    Route::get('/api/transactions', function () {
        $user = auth()->user();
        $transactions = $user->transactions()->latest()->paginate(25);
        return response()->json([
            'success' => true,
            'transactions' => $transactions->items(),
            'data' => $transactions->items(),
            'pagination' => [
                'total' => $transactions->total(),
                'current_page' => $transactions->currentPage(),
                'last_page' => $transactions->lastPage(),
            ],
        ]);
    });

    // Deposits
    Route::get('/api/deposits', [DepositController::class, 'index']);
    Route::get('/api/deposit-methods', [PaymentGatewayController::class, 'publicSettings']);
    Route::post('/api/deposits', [DepositController::class, 'store']);
    Route::post('/api/deposits/upload-screenshot', [DepositController::class, 'uploadScreenshot']);

    // Online Payments
    Route::post('/api/payments/checkout', [PaymentGatewayController::class, 'initiateCheckout']);

    // Deals & Escrow Lifecycle
    Route::get('/api/deals', [DealController::class, 'index']);
    Route::post('/api/deals', [DealController::class, 'store']);
    Route::get('/api/deals/{id}', [DealController::class, 'show']);
    Route::post('/api/deals/{id}/accept', [DealController::class, 'accept']);
    Route::post('/api/deals/{id}/decline', [DealController::class, 'decline']);
    Route::post('/api/deals/{id}/release', [DealController::class, 'release']);
    Route::post('/api/deals/{id}/message', [DealController::class, 'sendMessage']);
    Route::post('/api/deals/{id}/submit', [DealController::class, 'submitWork']);
    Route::post('/api/deals/{id}/deliverable', [DealController::class, 'submitWork']);
    Route::post('/api/deals/{id}/review-submission', [DealController::class, 'reviewSubmission']);
    Route::post('/api/deals/{id}/extension', [DealController::class, 'requestExtension']);
    Route::post('/api/deals/{id}/approve-extension', [DealController::class, 'approveExtension']);
    Route::post('/api/deals/{id}/report', [DealController::class, 'reportIssue']);
    Route::get('/api/deals/{id}/reports', [DealController::class, 'getReports']);
    Route::get('/api/deals/{id}/disputes', [DealController::class, 'getReports']);
    Route::post('/api/deals/{id}/disputes/{reportId}/reply', [DealController::class, 'replyDispute']);
    Route::post('/api/deals/{id}/custom-service', [DealController::class, 'requestCustomService']);

    // Deal Reviews
    Route::post('/api/deals/{id}/review', [ReviewController::class, 'store']);
    Route::get('/api/deals/{id}/can-review', [ReviewController::class, 'canReview']);

    // Notifications
    Route::get('/api/notifications', [NotificationController::class, 'index']);
    Route::post('/api/notifications', [NotificationController::class, 'store']);
    Route::post('/api/notifications/{id}/read', [NotificationController::class, 'markRead']);
    Route::post('/api/notifications/{id}/click', [NotificationController::class, 'trackClick']);
    Route::post('/api/notifications/read-all', [NotificationController::class, 'markAllRead']);

    // Withdrawal Methods & Requests
    Route::get('/api/withdrawal-methods', [WithdrawalController::class, 'methodsIndex']);
    Route::post('/api/withdrawal-methods', [WithdrawalController::class, 'methodStore']);
    Route::post('/api/withdrawal-methods/{id}/default', [WithdrawalController::class, 'methodSetDefault']);
    Route::delete('/api/withdrawal-methods/{id}', [WithdrawalController::class, 'methodDestroy']);
    Route::get('/api/withdrawals', [WithdrawalController::class, 'index']);
    Route::post('/api/withdrawals', [WithdrawalController::class, 'store']);

    // Support Tickets
    Route::get('/api/support-tickets', [SupportTicketController::class, 'index']);
    Route::get('/api/support/tickets', [SupportTicketController::class, 'index']);
    Route::post('/api/support/tickets', [SupportTicketController::class, 'store']);
    Route::post('/api/support-tickets/{id}/reply', [SupportTicketController::class, 'reply']);
    Route::post('/api/support/tickets/{id}/reply', [SupportTicketController::class, 'reply']);
    Route::post('/api/support-tickets/{id}/read', [SupportTicketController::class, 'markRead']);
    Route::post('/api/support-tickets/sync', [SupportTicketController::class, 'sync']);

    // Private File Access (Policy Gated)
    Route::get('/api/private/deposits/{deposit}', [FileAccessController::class, 'streamDepositReceipt']);
    Route::get('/api/private/support-attachments/{message}', [FileAccessController::class, 'streamSupportAttachment']);
    Route::get('/api/private/deals/{deal}/deliverables/{filename}', [FileAccessController::class, 'streamDealDeliverable'])->where('filename', '.*');
    Route::get('/api/private/kyc/{user}', [FileAccessController::class, 'streamKycDocument']);
    Route::get('/api/private/stream/{type}/{id}', [FileAccessController::class, 'streamById'])->name('private.files.stream');

    // MigratePay Connect (Real-Time User-to-User & Deal Communication)
    Route::prefix('api/connect')->group(function () {
        Route::get('/conversations', [ConnectController::class, 'index']);
        Route::post('/discover', [ConnectController::class, 'discover'])->middleware('throttle:20,1');
        Route::post('/conversations', [ConnectController::class, 'store']);
        Route::get('/conversations/{conversation}', [ConnectController::class, 'show']);
        Route::post('/conversations/{conversation}/messages', [ConnectController::class, 'sendMessage'])->middleware('throttle:60,1');
        Route::post('/conversations/{conversation}/read', [ConnectController::class, 'markRead']);
        Route::post('/conversations/{conversation}/delivered', [ConnectController::class, 'markDelivered']);
        Route::post('/conversations/{conversation}/typing', [ConnectController::class, 'typing'])->middleware('throttle:90,1');
        Route::post('/presence/ping', [ConnectController::class, 'pingPresence']);
        Route::get('/attachments/{attachment}', [ConnectController::class, 'streamAttachment']);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Administrative Endpoints (Strictly Gated by AdminMiddleware)
// ─────────────────────────────────────────────────────────────────────────────
Route::middleware(['auth', 'admin'])->group(function () {
    // Canonical Admin Routes (/api/admin/*)
    Route::prefix('api/admin')->group(function () {
        // Users, Profile Workspace & Authoritative Verification
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/users/export', [UserController::class, 'exportUsers']);
        Route::post('/users/bulk', [UserController::class, 'bulkAction']);
        Route::get('/users/{user}', [UserController::class, 'show']);
        Route::put('/users/{user}', [UserController::class, 'updateProfile']);
        Route::put('/users/{user}/status', [UserController::class, 'updateStatus']);
        Route::put('/users/{user}/verification', [UserController::class, 'updateVerification']);
        Route::post('/users/{user}/wallet-adjustment', [UserController::class, 'walletAdjustment']);
        Route::post('/users/{user}/notes', [UserController::class, 'addNote']);

        // Deposits
        Route::get('/deposits', [DepositController::class, 'adminIndex']);
        Route::get('/deposits/{id}', [DepositController::class, 'adminShow']);
        Route::post('/deposits/{id}/approve', [DepositController::class, 'approve']);
        Route::post('/deposits/{id}/reject', [DepositController::class, 'reject']);
        Route::post('/deposits/{id}/read', [DepositController::class, 'markAsRead']);

        // Deals, Projects & Disputes
        Route::get('/deals', [DealController::class, 'adminIndex']);
        Route::post('/deals/{id}/approve-funds', [DealController::class, 'adminApproveFunds']);
        Route::get('/reports', [DealController::class, 'adminReports']);
        Route::post('/reports/{id}/resolve', [DealController::class, 'adminResolveReport']);
        Route::get('/projects', [DealController::class, 'adminProjects']);
        Route::get('/projects/{id}', [DealController::class, 'adminProjectShow']);
        Route::post('/projects/{id}/intervene', [DealController::class, 'adminProjectIntervene']);

        // Disputes & Deals Management + Individual Dispute Workspace
        Route::prefix('disputes')->group(function () {
            Route::get('/', [AdminDisputeController::class, 'index']);
            Route::get('/{id}', [AdminDisputeController::class, 'show']);
            Route::post('/{id}/message', [AdminDisputeController::class, 'postMessage']);
            Route::post('/{id}/status', [AdminDisputeController::class, 'updateStatus']);
            Route::post('/{id}/assign', [AdminDisputeController::class, 'assignStaff']);
            Route::post('/{id}/priority', [AdminDisputeController::class, 'updatePriority']);
            Route::post('/{id}/request-evidence', [AdminDisputeController::class, 'requestEvidence']);
            Route::post('/{id}/resolve', [AdminDisputeController::class, 'resolveFinancial']);
        });

        // Withdrawals
        Route::get('/withdrawals', [WithdrawalController::class, 'adminIndex']);
        Route::get('/withdrawals/{id}', [WithdrawalController::class, 'adminShow']);
        Route::post('/withdrawals/{id}/approve', [WithdrawalController::class, 'adminApprove']);
        Route::post('/withdrawals/{id}/process', [WithdrawalController::class, 'adminProcess']);
        Route::post('/withdrawals/{id}/complete', [WithdrawalController::class, 'adminComplete']);
        Route::post('/withdrawals/{id}/reject', [WithdrawalController::class, 'adminReject']);
        Route::post('/withdrawals/{id}/fail', [WithdrawalController::class, 'adminFail']);

        // Coupons & Analytics
        Route::get('/coupons', [CouponController::class, 'index']);
        Route::get('/coupons/analytics', [CouponController::class, 'analytics']);
        Route::post('/coupons', [CouponController::class, 'store']);
        Route::get('/coupons/{id}', [CouponController::class, 'show']);
        Route::put('/coupons/{id}', [CouponController::class, 'update']);
        Route::post('/coupons/{id}/duplicate', [CouponController::class, 'duplicate']);
        Route::post('/coupons/{id}/toggle', [CouponController::class, 'toggleStatus']);
        Route::delete('/coupons/{id}', [CouponController::class, 'destroy']);

        // Reviews
        Route::get('/reviews', [ReviewController::class, 'adminIndex']);
        Route::delete('/reviews/{id}', [ReviewController::class, 'destroy']);

        // Banners
        Route::get('/banners', [BannerController::class, 'index']);
        Route::post('/banners', [BannerController::class, 'store']);
        Route::get('/banners/{banner}', [BannerController::class, 'show']);
        Route::put('/banners/{banner}', [BannerController::class, 'update']);
        Route::post('/banners/{banner}/duplicate', [BannerController::class, 'duplicate']);
        Route::post('/banners/{banner}/toggle', [BannerController::class, 'toggleStatus']);
        Route::delete('/banners/{banner}', [BannerController::class, 'destroy']);

        // Broadcast Alerts & Delivery Analytics
        Route::get('/broadcasts', [BroadcastController::class, 'index']);
        Route::get('/broadcasts/analytics', [BroadcastController::class, 'analytics']);
        Route::get('/broadcasts/audience-preview', [BroadcastController::class, 'audiencePreview']);
        Route::get('/broadcasts/users', [BroadcastController::class, 'userSearch']);
        Route::post('/broadcasts/test', [BroadcastController::class, 'testSend']);
        Route::post('/broadcasts', [BroadcastController::class, 'store']);
        Route::get('/broadcasts/{id}', [BroadcastController::class, 'show']);
        Route::put('/broadcasts/{id}', [BroadcastController::class, 'update']);
        Route::post('/broadcasts/{id}/duplicate', [BroadcastController::class, 'duplicate']);
        Route::post('/broadcasts/{id}/cancel', [BroadcastController::class, 'cancel']);
        Route::post('/broadcasts/{id}/retry', [BroadcastController::class, 'retry']);

        // Support Tickets Queue & Workspace
        Route::get('/support-tickets', [SupportTicketController::class, 'adminQueue']);
        Route::post('/support-tickets', [SupportTicketController::class, 'store']);
        Route::post('/support-tickets/{id}/reply', [SupportTicketController::class, 'reply']);
        Route::post('/support-tickets/{id}/status', [SupportTicketController::class, 'updateStatus']);
        Route::post('/support-tickets/{id}/assign', [SupportTicketController::class, 'assign']);
        Route::post('/support-tickets/{id}/priority', [SupportTicketController::class, 'updatePriority']);
        Route::post('/support-tickets/{id}/read', [SupportTicketController::class, 'markRead']);
        Route::post('/support-tickets/{id}/close', [SupportTicketController::class, 'close']);

        // AI Settings, Chat History & Knowledge Base
        Route::get('/ai-settings', [AiAdminController::class, 'getSettings']);
        Route::post('/ai-settings', [AiAdminController::class, 'saveSettings']);
        Route::get('/ai-chat-history', [AiAdminController::class, 'getHistory']);
        Route::get('/knowledge-base', [KnowledgeBaseController::class, 'index']);
        Route::post('/knowledge-base', [KnowledgeBaseController::class, 'store']);
        Route::put('/knowledge-base/{id}', [KnowledgeBaseController::class, 'update']);
        Route::delete('/knowledge-base/{id}', [KnowledgeBaseController::class, 'destroy']);
        Route::post('/knowledge-base/categories', [KnowledgeBaseController::class, 'storeCategory']);
        Route::put('/knowledge-base/categories/{id}', [KnowledgeBaseController::class, 'updateCategory']);
        Route::delete('/knowledge-base/categories/{id}', [KnowledgeBaseController::class, 'destroyCategory']);

        // Analytics & Master Ledger Control Center
        Route::get('/reports/ledger', [AnalyticsController::class, 'getLedger']);
        Route::get('/analytics/dashboard', [AnalyticsController::class, 'getDashboardMetrics']);
        Route::get('/analytics/control-tower', [AnalyticsController::class, 'getControlTowerData']);

        Route::prefix('financial')->group(function () {
            Route::get('/overview', [AdminFinancialController::class, 'overview']);
            Route::get('/transactions', [AdminFinancialController::class, 'transactions']);
            Route::get('/transactions/{id}', [AdminFinancialController::class, 'transactionDetail']);
            Route::get('/reconciliation', [AdminFinancialController::class, 'reconciliation']);
            Route::get('/expenses', [AdminFinancialController::class, 'expensesIndex']);
            Route::post('/expenses', [AdminFinancialController::class, 'expenseStore']);
            Route::post('/expenses/{expense}', [AdminFinancialController::class, 'expenseUpdate']);
            Route::post('/expenses/{expense}/reverse', [AdminFinancialController::class, 'expenseReverse']);
            Route::get('/expenses/{expense}/receipt', [AdminFinancialController::class, 'expenseReceipt']);
            Route::get('/export/pdf', [AdminFinancialController::class, 'exportPdf']);
            Route::get('/export/excel', [AdminFinancialController::class, 'exportExcel']);
        });

        // Commission Tiers & Pricing Simulation
        Route::get('/commissions', [CommissionController::class, 'index']);
        Route::post('/commissions', [CommissionController::class, 'update']);
        Route::post('/commissions/simulate', [CommissionController::class, 'simulate']);

        // Payment Vault (Gateways CRUD, Assets, Test Connection & Analytics)
        Route::get('/gateway-settings', [PaymentGatewayController::class, 'adminIndex']);
        Route::post('/gateway-settings/{gateway}', [PaymentGatewayController::class, 'adminUpdate']);
        Route::prefix('payment-gateways')->group(function () {
            Route::get('/', [PaymentGatewayController::class, 'adminIndex']);
            Route::post('/', [PaymentGatewayController::class, 'adminStore']);
            Route::post('/upload-asset', [PaymentGatewayController::class, 'uploadAsset']);
            Route::get('/transactions', [PaymentGatewayController::class, 'adminTransactions']);
            Route::put('/{gateway}', [PaymentGatewayController::class, 'adminUpdate']);
            Route::post('/{gateway}/duplicate', [PaymentGatewayController::class, 'adminDuplicate']);
            Route::post('/{gateway}/toggle', [PaymentGatewayController::class, 'adminToggleStatus']);
            Route::post('/{gateway}/test-connection', [PaymentGatewayController::class, 'adminTestConnection']);
            Route::delete('/{gateway}', [PaymentGatewayController::class, 'adminDestroy']);
        });

        // Media Vault Asset Library
        Route::get('/media', [MediaController::class, 'index']);
        Route::post('/media/upload', [MediaController::class, 'upload']);
        Route::put('/media/{id}', [MediaController::class, 'update']);
        Route::post('/media/{id}/replace', [MediaController::class, 'replace']);
        Route::post('/media/bulk', [MediaController::class, 'bulk']);
        Route::delete('/media/{id}', [MediaController::class, 'destroy']);

        // CMS & Blog Management
        Route::get('/cms', [CmsBlogController::class, 'adminCmsIndex']);
        Route::post('/cms', [CmsBlogController::class, 'adminCmsStore']);
        Route::put('/cms/{id}', [CmsBlogController::class, 'adminCmsUpdate']);
        Route::delete('/cms/{id}', [CmsBlogController::class, 'adminCmsDestroy']);
        Route::get('/blog', [CmsBlogController::class, 'adminBlogIndex']);
        Route::get('/blog/{id}', [CmsBlogController::class, 'adminBlogShow']);
        Route::post('/blog', [CmsBlogController::class, 'adminBlogStore']);
        Route::put('/blog/{id}', [CmsBlogController::class, 'adminBlogUpdate']);
        Route::post('/blog/{id}/duplicate', [CmsBlogController::class, 'adminBlogDuplicate']);
        Route::post('/blog/bulk', [CmsBlogController::class, 'adminBlogBulk']);
        Route::delete('/blog/{id}', [CmsBlogController::class, 'adminBlogDestroy']);

        // Security Governance & Policies
        Route::get('/security/policies', [SecurityPolicyController::class, 'getPolicies']);
        Route::post('/security/policies', [SecurityPolicyController::class, 'updatePolicies']);

        // Staff Privileges, Role Hierarchy, Sessions & Activity Audit
        Route::prefix('staff')->group(function () {
            Route::get('/', [AdminStaffController::class, 'index']);
            Route::post('/', [AdminStaffController::class, 'store']);
            Route::get('/activity-logs', [AdminStaffController::class, 'activityLogs']);
            Route::get('/{id}', [AdminStaffController::class, 'show'])->whereNumber('id');
            Route::put('/{id}', [AdminStaffController::class, 'update'])->whereNumber('id');
            Route::post('/{id}/status', [AdminStaffController::class, 'toggleStatus'])->whereNumber('id');
            Route::get('/{id}/sessions', [AdminStaffController::class, 'sessions'])->whereNumber('id');
            Route::post('/{id}/sessions/{sessionId}/revoke', [AdminStaffController::class, 'revokeSession'])->whereNumber(['id', 'sessionId']);
            Route::post('/{id}/logout-all', [AdminStaffController::class, 'logoutAllDevices'])->whereNumber('id');
        });

        // Navigation Menu Builder & Display Locations
        Route::prefix('menus')->group(function () {
            Route::get('/', [AdminNavigationMenuController::class, 'index']);
            Route::post('/', [AdminNavigationMenuController::class, 'store']);
            Route::get('/{id}', [AdminNavigationMenuController::class, 'show'])->whereNumber('id');
            Route::put('/{id}', [AdminNavigationMenuController::class, 'updateStructure'])->whereNumber('id');
            Route::post('/{id}/publish', [AdminNavigationMenuController::class, 'publish'])->whereNumber('id');
            Route::post('/{id}/duplicate', [AdminNavigationMenuController::class, 'duplicate'])->whereNumber('id');
            Route::delete('/{id}', [AdminNavigationMenuController::class, 'destroy'])->whereNumber('id');
        });

        // Connect Communication Oversight & Audit Logs
        Route::prefix('connect')->group(function () {
            Route::get('/conversations', [ConnectAdminController::class, 'index']);
            Route::get('/users/{user}/conversations', [ConnectAdminController::class, 'userConversations']);
            Route::get('/conversations/{conversation}', [ConnectAdminController::class, 'show']);
            Route::post('/conversations/{conversation}/lock', [ConnectAdminController::class, 'lock']);
            Route::post('/conversations/{conversation}/unlock', [ConnectAdminController::class, 'unlock']);
            Route::post('/conversations/{conversation}/notice', [ConnectAdminController::class, 'postNotice']);
            Route::get('/attachments/{attachment}', [ConnectAdminController::class, 'streamAttachment']);
            Route::get('/audit-logs', [ConnectAdminController::class, 'auditLogs']);
        });
    });

    // Categories Admin Management
    Route::get('/api/admin/categories', [CategoryController::class, 'index']);
    Route::post('/api/categories', [CategoryController::class, 'store']);
    Route::post('/api/admin/categories', [CategoryController::class, 'store']);
    Route::put('/api/categories/{id}', [CategoryController::class, 'update']);
    Route::put('/api/admin/categories/{id}', [CategoryController::class, 'update']);
    Route::delete('/api/categories/{id}', [CategoryController::class, 'destroy']);
    Route::delete('/api/admin/categories/{id}', [CategoryController::class, 'destroy']);

    // Backward-Compatible Aliases for existing adminApi.js
    Route::get('/api/users', [UserController::class, 'index']);
    Route::put('/api/users/{user}/status', [UserController::class, 'updateStatus']);
    Route::put('/api/users/{user}/verification', [UserController::class, 'updateVerification']);
});
