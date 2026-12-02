<?php

namespace App\Policies;

use App\Models\Conversation;
use App\Models\Report;
use App\Models\User;

class ConversationPolicy
{
    /**
     * Determine whether the user is an authorized participant of the conversation.
     */
    public function view(User $user, Conversation $conversation): bool
    {
        if (!$user->isActive()) {
            return false;
        }

        if ($conversation->isDeal()) {
            $deal = $conversation->deal;
            if (!$deal) {
                return false;
            }
            $isDealParty = $deal->initiator_id === $user->id
                || $deal->counterparty_id === $user->id
                || strtolower(trim((string) $deal->counterparty_email)) === strtolower(trim((string) $user->email));

            if (!$isDealParty) {
                return false;
            }
        }

        return $conversation->participantRecords()
            ->where('user_id', $user->id)
            ->exists();
    }

    /**
     * Determine whether the user can send messages in this conversation.
     */
    public function sendMessage(User $user, Conversation $conversation): bool
    {
        if ($conversation->isLocked()) {
            return false;
        }

        return $this->view($user, $conversation);
    }

    /**
     * Determine whether an administrator/staff member can inspect a target user's conversations.
     */
    public function adminInspectUser(User $admin, User $targetUser): bool
    {
        if (!$admin->isActive() || !$admin->isStaff()) {
            return false;
        }

        if ($admin->isAdmin()) {
            return true;
        }

        // Co-admins cannot inspect root admin accounts
        if ($admin->hasRole('co-admin', 'co_admin')) {
            return !$targetUser->isAdmin();
        }

        // Support staff cannot inspect arbitrary general user communication lists;
        // they may only view disputed deal conversations via adminViewConversation.
        if ($admin->hasRole('support', 'support-team')) {
            return !$targetUser->isStaff();
        }

        return false;
    }

    /**
     * Determine whether an administrator/staff member can view a specific conversation.
     */
    public function adminView(User $admin, Conversation $conversation): bool
    {
        if (!$admin->isActive() || !$admin->isStaff()) {
            return false;
        }

        if ($admin->isAdmin()) {
            return true;
        }

        // Co-admins can inspect non-admin conversations
        if ($admin->hasRole('co-admin', 'co_admin')) {
            $hasRootAdmin = $conversation->participants()
                ->whereRaw("LOWER(role) = 'admin'")
                ->exists();
            return !$hasRootAdmin;
        }

        // Support staff: strictly restricted to disputed deal conversations only
        if ($admin->hasRole('support', 'support-team')) {
            if (!$conversation->isDeal() || !$conversation->deal) {
                return false;
            }

            if ($conversation->deal->status === 'disputed') {
                return true;
            }

            return Report::where('deal_id', $conversation->deal_id)
                ->where('status', 'open')
                ->exists();
        }

        // Editorial and other roles are denied
        return false;
    }

    /**
     * Determine whether an administrator can perform an explicit intervention
     * (lock/unlock conversation or post an official attributable admin notice).
     */
    public function adminIntervene(User $admin, Conversation $conversation): bool
    {
        if (!$admin->isActive()) {
            return false;
        }

        if ($admin->isAdmin()) {
            return true;
        }

        if ($admin->hasRole('co-admin', 'co_admin')) {
            return $this->adminView($admin, $conversation);
        }

        return false;
    }

    /**
     * Determine whether an administrator can view communication audit logs.
     */
    public function adminViewAuditLogs(User $admin): bool
    {
        return $admin->isActive() && ($admin->isAdmin() || $admin->hasRole('co-admin', 'co_admin'));
    }
}
