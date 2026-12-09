<?php

namespace App\Http\Controllers;

use App\Services\SupportTicketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class SupportTicketController extends Controller
{
    public function __construct(
        protected SupportTicketService $ticketService
    ) {}

    /**
     * Get tickets formatted cleanly for User or Staff clients.
     */
    public function index(Request $request): JsonResponse
    {
        $tickets = $this->ticketService->getFormattedTickets(
            Auth::user(),
            $request->query('source'),
            $request->query('guest_email')
        );

        return response()->json([
            'success' => true,
            'tickets' => $tickets,
        ]);
    }

    /**
     * Admin: Paginated & filterable Support Queue with summary metrics and agent assignment list.
     */
    public function adminQueue(Request $request): JsonResponse
    {
        $queue = $this->ticketService->getAdminQueue([
            'search'      => $request->query('search'),
            'status'      => $request->query('status', 'all'),
            'priority'    => $request->query('priority', 'all'),
            'category'    => $request->query('category', 'all'),
            'agent_id'    => $request->query('agent_id') ?: $request->query('assigned_to', 'all'),
            'date_from'   => $request->query('date_from'),
            'date_to'     => $request->query('date_to'),
            'unread_only' => $request->boolean('unread_only'),
            'sort'        => $request->query('sort', 'latest'),
            'per_page'    => $request->query('per_page', 10),
        ]);

        return response()->json($queue);
    }

    /**
     * Create a new support ticket (Customer, Guest, or Admin creating on behalf of user).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'subject'        => 'required|string|max:255',
            'category'       => 'nullable|string|max:100',
            'message'        => 'required|string',
            'priority'       => 'nullable|string|max:50',
            'attachment'     => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf,zip,doc,docx|max:10240',
            'attachments'    => 'nullable|array|max:5',
            'attachments.*'  => 'file|mimes:jpg,jpeg,png,webp,pdf,zip,doc,docx|max:10240',
            'source'         => 'nullable|string|max:50',
            'guest_name'     => 'nullable|string|max:100',
            'guest_email'    => 'nullable|email|max:100',
            'target_user_id' => 'nullable|integer|exists:users,id',
            'user_id'        => 'nullable|integer|exists:users,id',
            'assigned_to'    => 'nullable|integer|exists:users,id',
        ]);

        if (!isset($validated['target_user_id']) && isset($validated['user_id'])) {
            $validated['target_user_id'] = $validated['user_id'];
        }

        $ticket = $this->ticketService->createTicket(
            Auth::user(),
            $validated,
            $request->file('attachment'),
            $request->file('attachments', [])
        );

        return response()->json([
            'success' => true,
            'message' => 'Support ticket created successfully.',
            'ticket'  => $this->ticketService->formatTicket($ticket, Auth::user()?->isStaff() ?? false),
        ], 201);
    }

    /**
     * Reply (or post private internal note) on a support ticket.
     */
    public function reply(Request $request, string $id): JsonResponse
    {
        $request->validate([
            'message'          => 'required|string',
            'attachment'       => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf,zip,doc,docx|max:10240',
            'attachments'      => 'nullable|array|max:5',
            'attachments.*'    => 'file|mimes:jpg,jpeg,png,webp,pdf,zip,doc,docx|max:10240',
            'guest_email'      => 'nullable|email',
            'is_internal_note' => 'nullable|boolean',
        ]);

        $message = $this->ticketService->replyTicket(
            Auth::user(),
            $id,
            $request->input('message'),
            $request->file('attachment'),
            $request->input('guest_email'),
            $request->boolean('is_internal_note'),
            $request->file('attachments', [])
        );

        return response()->json([
            'success' => true,
            'message' => $message,
        ]);
    }

    /**
     * Admin: Update ticket status (Open, In Progress, Waiting for User, Waiting for Support, Resolved, Closed).
     */
    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|string|in:' . implode(',', SupportTicketService::VALID_STATUSES),
            'note'   => 'nullable|string|max:500',
        ]);

        $ticket = $this->ticketService->updateStatus(Auth::user(), $id, $validated['status'], $validated['note'] ?? null);

        return response()->json([
            'success' => true,
            'message' => 'Ticket status updated.',
            'ticket'  => $this->ticketService->formatTicket($ticket, true),
        ]);
    }

    /**
     * Admin: Assign or reassign support agent.
     */
    public function assign(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'assigned_to' => 'nullable|integer|exists:users,id',
        ]);

        $ticket = $this->ticketService->assignTicket(Auth::user(), $id, $validated['assigned_to'] ?? null);

        return response()->json([
            'success' => true,
            'message' => 'Ticket assignment updated.',
            'ticket'  => $this->ticketService->formatTicket($ticket, true),
        ]);
    }

    /**
     * Admin: Update priority.
     */
    public function updatePriority(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'priority' => 'required|string|in:Low,Normal,Medium,High,Urgent,low,normal,medium,high,urgent',
        ]);

        $ticket = $this->ticketService->updatePriority(Auth::user(), $id, $validated['priority']);

        return response()->json([
            'success' => true,
            'message' => 'Priority updated.',
            'ticket'  => $this->ticketService->formatTicket($ticket, true),
        ]);
    }

    /**
     * Mark ticket conversation messages read for the authenticated participant.
     */
    public function markRead(string $id): JsonResponse
    {
        if (Auth::check()) {
            $this->ticketService->markConversationRead(Auth::user(), $id);
        }
        return response()->json(['success' => true]);
    }

    /**
     * Admin: Close a support ticket.
     */
    public function close(string $id): JsonResponse
    {
        $ticket = $this->ticketService->closeTicket(Auth::user(), $id);
        return response()->json([
            'success' => true,
            'message' => 'Ticket closed successfully.',
            'ticket'  => $this->ticketService->formatTicket($ticket, true),
        ]);
    }

    /**
     * Sync local storage tickets to database.
     */
    public function sync(Request $request): JsonResponse
    {
        $request->validate(['tickets' => 'required|array']);
        $this->ticketService->syncLocalTickets(Auth::user(), $request->input('tickets'));

        return response()->json(['success' => true]);
    }
}
