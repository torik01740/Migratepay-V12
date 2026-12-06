<?php

namespace App\Http\Controllers;

use App\Services\WithdrawalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use RuntimeException;

class WithdrawalController extends Controller
{
    public function __construct(
        protected WithdrawalService $withdrawalService
    ) {}

    /**
     * List current user's saved withdrawal methods.
     */
    public function methodsIndex(): JsonResponse
    {
        $methods = $this->withdrawalService->getUserMethods(Auth::id());

        return response()->json([
            'success' => true,
            'methods' => $methods,
        ]);
    }

    /**
     * Store or update a withdrawal method for current user.
     */
    public function methodStore(Request $request, ?int $id = null): JsonResponse
    {
        $validated = $request->validate([
            'type'            => 'required|in:bank,mobile',
            'bank_name'       => 'nullable|string|max:120',
            'branch'          => 'nullable|string|max:120',
            'routing_number'  => 'nullable|string|max:50',
            'account_name'    => 'nullable|string|max:120',
            'account_number'  => 'nullable|string|max:100',
            'mobile_provider' => 'nullable|string|max:50',
            'mobile_number'   => 'nullable|string|max:50',
            'is_default'      => 'nullable|boolean',
        ]);

        $res = $this->withdrawalService->storeMethod(Auth::user(), $validated, $id);

        return response()->json([
            'success' => true,
            'message' => $res['message'],
            'method'  => $res['method'],
        ], $id ? 200 : 201);
    }

    /**
     * Set a specific withdrawal method as default.
     */
    public function methodSetDefault(int $id): JsonResponse
    {
        $method = $this->withdrawalService->setDefaultMethod(Auth::user(), $id);

        return response()->json([
            'success' => true,
            'message' => 'Default payout method updated.',
            'method'  => $method,
        ]);
    }

    /**
     * Delete a user's saved withdrawal method.
     */
    public function methodDestroy(int $id): JsonResponse
    {
        try {
            $this->withdrawalService->deleteMethod(Auth::user(), $id);

            return response()->json([
                'success' => true,
                'message' => 'Withdrawal method removed successfully.',
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * List current user's withdrawal history.
     */
    public function index(): JsonResponse
    {
        $withdrawals = $this->withdrawalService->getUserWithdrawals(Auth::id());

        return response()->json([
            'success'     => true,
            'withdrawals' => $withdrawals,
        ]);
    }

    /**
     * Request a new withdrawal (atomically reserves funds & generates WDR-ref).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'withdrawal_method_id' => 'required|integer',
            'amount'               => 'required|numeric|min:100|max:10000000',
        ]);

        try {
            $res = $this->withdrawalService->requestWithdrawal(Auth::user(), $validated);

            return response()->json([
                'success'        => true,
                'message'        => 'Withdrawal request submitted successfully.',
                'withdrawal'     => $res['withdrawal'],
                'wallet_balance' => $res['wallet_balance'],
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: List all withdrawal requests with filters, masked payout details & KPI summary.
     */
    public function adminIndex(Request $request): JsonResponse
    {
        $filters = [
            'status'     => $request->query('status'),
            'method'     => $request->query('method'),
            'search'     => $request->query('search'),
            'request_id' => $request->query('request_id'),
            'min_amount' => $request->query('min_amount'),
            'max_amount' => $request->query('max_amount'),
            'date_from'  => $request->query('date_from'),
            'date_to'    => $request->query('date_to'),
            'high_value' => $request->boolean('high_value'),
            'flagged'    => $request->boolean('flagged'),
            'sort'       => $request->query('sort', 'newest'),
        ];

        $withdrawals = $this->withdrawalService->getAdminWithdrawals($filters);
        $summary = $this->withdrawalService->getAdminWithdrawalSummary();

        return response()->json([
            'success'     => true,
            'withdrawals' => $withdrawals,
            'summary'     => $summary,
        ]);
    }

    /**
     * Admin: View full withdrawal request details with permission-checked optional reveal.
     */
    public function adminShow(Request $request, int $id): JsonResponse
    {
        $reveal = $request->boolean('reveal');
        $withdrawal = $this->withdrawalService->getAdminWithdrawalDetail($id, Auth::user(), $reveal);

        return response()->json([
            'success'    => true,
            'withdrawal' => $withdrawal,
        ]);
    }

    /**
     * Admin: Approve a pending withdrawal (authorizes payout queue).
     */
    public function adminApprove(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note'       => 'nullable|string|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $withdrawal = $this->withdrawalService->approveWithdrawal(
                $id,
                Auth::user(),
                $validated['admin_note'] ?? null,
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'    => true,
                'message'    => 'Withdrawal approved and queued for payout.',
                'withdrawal' => $withdrawal,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Move an approved withdrawal into Processing (payout initiated).
     */
    public function adminProcess(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'payout_reference' => 'nullable|string|max:120',
            'admin_note'       => 'nullable|string|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $withdrawal = $this->withdrawalService->processWithdrawal(
                $id,
                Auth::user(),
                $validated['payout_reference'] ?? null,
                $validated['admin_note'] ?? null,
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'    => true,
                'message'    => 'Withdrawal marked as Processing.',
                'withdrawal' => $withdrawal,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Finalize payout as Completed after verifying 4-item checklist & payout reference.
     */
    public function adminComplete(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'payout_reference'       => 'required|string|min:2|max:120',
            'verification_checklist' => 'required|array',
            'admin_note'             => 'nullable|string|max:500',
            'decision_message'       => 'nullable|string|max:500',
        ]);

        try {
            $withdrawal = $this->withdrawalService->completeWithdrawal(
                $id,
                Auth::user(),
                $validated['payout_reference'],
                $validated['verification_checklist'],
                $validated['admin_note'] ?? null,
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'    => true,
                'message'    => 'Withdrawal payout verified and marked Completed.',
                'withdrawal' => $withdrawal,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Reject a withdrawal request and atomically refund user wallet.
     */
    public function adminReject(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note'       => 'required|string|min:2|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $withdrawal = $this->withdrawalService->rejectWithdrawal(
                $id,
                Auth::user(),
                $validated['admin_note'],
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'    => true,
                'message'    => 'Withdrawal rejected and reserved funds returned to user wallet.',
                'withdrawal' => $withdrawal,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Mark an approved/processing payout as Failed and refund reserved funds.
     */
    public function adminFail(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note'       => 'required|string|min:2|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $withdrawal = $this->withdrawalService->failWithdrawal(
                $id,
                Auth::user(),
                $validated['admin_note'],
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'    => true,
                'message'    => 'Withdrawal marked Failed and funds refunded to user wallet.',
                'withdrawal' => $withdrawal,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }
}
