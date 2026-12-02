<?php

use App\Models\Conversation;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('connect.user.{userId}', function ($user, $userId) {
    return (int) $user->id === (int) $userId && $user->isActive();
});

Broadcast::channel('connect.conversation.{conversationId}', function ($user, $conversationId) {
    $conversation = Conversation::with('deal')->find((int) $conversationId);
    if (!$conversation) {
        return false;
    }

    if (!$user->can('view', $conversation)) {
        return false;
    }

    return [
        'id'                 => $user->id,
        'name'               => $user->name,
        'show_online_status' => (bool) $user->show_online_status,
    ];
});

Broadcast::channel('connect.online', function ($user) {
    if (!$user->isActive() || !$user->show_online_status) {
        return false;
    }

    return [
        'id'   => $user->id,
        'name' => $user->name,
    ];
});
