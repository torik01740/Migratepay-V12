<?php

namespace App\Http\Controllers;

use App\Services\DepositService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use RuntimeException;

class DepositController extends Controller
{
    public function __construct(
        protected DepositService $depositService
    ) {}

    /**
     * List current user's deposits.
     */
    public function index(): JsonResponse
    {
        $deposits = $this->depositService->getUserDeposits(Auth::id());

        return response()->json([
            'success'  => true,
            'deposits' => $deposits,
        ]);
    }

    /**
     * Create a deposit request with optional multipart proof image.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'amount'          => 'required|numeric|min:1|max:50000000',
            'gateway'         => 'required|string|max:100',
            'transaction_id'  => 'nullable|string|max:120',
            'proof_note'      => 'nullable|string|max:500',
            'screenshot_path' => 'nullable|string|max:500',
            'screenshot'      => 'nullable|image|max:5120',
        ]);

        try {
            $deposit = $this->depositService->createDeposit(
                Auth::user(),
                $validated,
                $request->file('screenshot')
            );

            return response()->json([
                'success' => true,
                'message' => 'Deposit request submitted successfully and is awaiting admin verification.',
                'deposit' => $deposit,
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Upload a proof screenshot separately and return private storage path.
     */
    public function uploadScreenshot(Request $request): JsonResponse
    {
        $request->validate([
            'screenshot' => 'required|image|max:5120',
        ]);

        $res = $this->depositService->storeScreenshot($request->file('screenshot'));

        return response()->json([
            'success' => true,
            'path'    => $res['path'],
            'url'     => $res['url'],
        ]);
    }

    /**
     * Admin: List all deposits with optional filters, search & KPI summary.
     */
    public function adminIndex(Request $request): JsonResponse
    {
        $filters = [
            'status'         => $request->query('status'),
            'gateway'        => $request->query('gateway'),
            'search'         => $request->query('search'),
            'request_id'     => $request->query('request_id'),
            'transaction_id' => $request->query('transaction_id'),
            'min_amount'     => $request->query('min_amount'),
            'max_amount'     => $request->query('max_amount'),
            'date_from'      => $request->query('date_from'),
            'date_to'        => $request->query('date_to'),
            'long_pending'   => $request->boolean('long_pending'),
            'sort'           => $request->query('sort', 'newest'),
        ];

        $deposits = $this->depositService->getAdminDeposits($filters);
        $summary = $this->depositService->getAdminDepositSummary();

        return response()->json([
            'success'  => true,
            'deposits' => $deposits,
            'summary'  => $summary,
        ]);
    }

    /**
     * Admin: Get a single deposit detail with proof metadata & verification history.
     */
    public function adminShow(int $id): JsonResponse
    {
        $deposit = $this->depositService->getAdminDepositDetail($id);

        return response()->json([
            'success' => true,
            'deposit' => $deposit,
        ]);
    }

    /**
     * Admin: Approve a deposit and atomically credit wallet.
     */
    public function approve(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note'       => 'nullable|string|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $result = $this->depositService->approveDeposit(
                $id,
                Auth::user(),
                $validated['admin_note'] ?? null,
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success'        => true,
                'message'        => 'Deposit approved and funds credited to user wallet.',
                'deposit'        => $result['deposit'],
                'wallet_balance' => $result['wallet_balance'],
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Reject a deposit request.
     */
    public function reject(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note'       => 'required|string|min:2|max:500',
            'decision_message' => 'nullable|string|max:500',
        ]);

        try {
            $deposit = $this->depositService->rejectDeposit(
                $id,
                Auth::user(),
                $validated['admin_note'],
                $validated['decision_message'] ?? null
            );

            return response()->json([
                'success' => true,
                'message' => 'Deposit request rejected.',
                'deposit' => $deposit,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Mark a deposit as read by admin.
     */
    public function markAsRead(int $id): JsonResponse
    {
        $deposit = $this->depositService->markAsRead($id, Auth::user());

        return response()->json([
            'success' => true,
            'deposit' => $deposit,
        ]);
    }
}
