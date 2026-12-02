<?php

namespace Tests\Feature\Connect;

use App\Events\ConnectConversationUpdated;
use App\Events\ConnectMessageDelivered;
use App\Events\ConnectMessageSent;
use App\Events\ConnectMessagesRead;
use App\Events\ConnectTypingUpdated;
use App\Models\CommunicationAuditLog;
use App\Models\Conversation;
use App\Models\Deal;
use App\Models\Message;
use App\Models\MessageAttachment;
use App\Models\Notification;
use App\Models\User;
use App\Services\DealService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ConnectCommunicationTest extends TestCase
{
    use RefreshDatabase;

    private User $alice;
    private User $bob;
    private User $charlie;
    private User $admin;
    private User $coAdmin;
    private User $support;
    private User $editorial;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('private');

        $this->alice = User::factory()->create([
            'name'                => 'Alice Rahman',
            'username'            => 'alice_r',
            'email'               => 'alice@example.com',
            'password'            => Hash::make('Secret123!'),
            'role'                => 'user',
            'status'              => 'Active',
            'verification_status' => 'VERIFIED',
            'wallet_balance'      => 10000.00,
            'show_email_publicly' => false,
            'show_online_status'  => true,
        ]);

        $this->bob = User::factory()->create([
            'name'                => 'Bob Hasan',
            'username'            => 'bob_h',
            'email'               => 'bob@example.com',
            'password'            => Hash::make('Secret123!'),
            'role'                => 'user',
            'status'              => 'Active',
            'verification_status' => 'NOT_VERIFIED',
            'wallet_balance'      => 5000.00,
            'show_email_publicly' => false,
            'show_online_status'  => true,
        ]);

        $this->charlie = User::factory()->create([
            'name'                => 'Charlie Intruder',
            'username'            => 'charlie_i',
            'email'               => 'charlie@example.com',
            'password'            => Hash::make('Secret123!'),
            'role'                => 'user',
            'status'              => 'Active',
            'show_email_publicly' => true,
            'show_online_status'  => false,
        ]);

        $this->admin = User::factory()->create([
            'name'     => 'Root Admin',
            'email'    => 'rootadmin@migratepay.com',
            'role'     => 'admin',
            'status'   => 'Active',
        ]);

        $this->coAdmin = User::factory()->create([
            'name'     => 'Co Admin',
            'email'    => 'coadmin@migratepay.com',
            'role'     => 'co-admin',
            'status'   => 'Active',
        ]);

        $this->support = User::factory()->create([
            'name'     => 'Support Agent',
            'email'    => 'support@migratepay.com',
            'role'     => 'support',
            'status'   => 'Active',
        ]);

        $this->editorial = User::factory()->create([
            'name'     => 'Editorial Staff',
            'email'    => 'editor@migratepay.com',
            'role'     => 'editorial',
            'status'   => 'Active',
        ]);
    }

    public function test_email_discovery_respects_privacy_and_blocks_self_or_unavailable(): void
    {
        // Bob has show_email_publicly = false -> email must NOT be echoed back
        $res = $this->actingAs($this->alice)->postJson('/api/connect/discover', [
            'email' => 'bob@example.com',
        ]);
        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('recipient.id', $this->bob->id)
            ->assertJsonPath('recipient.name', 'Bob Hasan')
            ->assertJsonPath('recipient.show_email_publicly', false)
            ->assertJsonPath('recipient.email', null);

        // Charlie has show_email_publicly = true -> email is visible
        $res2 = $this->actingAs($this->alice)->postJson('/api/connect/discover', [
            'email' => 'charlie@example.com',
        ]);
        $res2->assertStatus(200)
            ->assertJsonPath('recipient.show_email_publicly', true)
            ->assertJsonPath('recipient.email', 'charlie@example.com');

        // Public profile API also respects show_email_publicly
        $this->getJson('/user/' . $this->bob->username)
            ->assertStatus(200)
            ->assertJsonMissing(['email' => 'bob@example.com']);
        $this->getJson('/user/' . $this->charlie->username)
            ->assertStatus(200)
            ->assertJsonPath('user.email', 'charlie@example.com');

        // Self-messaging blocked
        $this->actingAs($this->alice)->postJson('/api/connect/discover', [
            'email' => 'alice@example.com',
        ])->assertStatus(422);

        // Staff account cannot be discovered as customer peer
        $this->actingAs($this->alice)->postJson('/api/connect/discover', [
            'email' => 'rootadmin@migratepay.com',
        ])->assertStatus(404);

        // Nonexistent account
        $this->actingAs($this->alice)->postJson('/api/connect/discover', [
            'email' => 'nobody@example.com',
        ])->assertStatus(404);
    }

    public function test_general_conversation_prevents_duplicates_and_tracks_unread_and_receipts(): void
    {
        Event::fake([
            ConnectMessageSent::class,
            ConnectMessageDelivered::class,
            ConnectMessagesRead::class,
            ConnectTypingUpdated::class,
        ]);

        // Alice starts general conversation with Bob
        $c1 = $this->actingAs($this->alice)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->bob->id,
        ]);
        $c1->assertStatus(201);
        $convId = $c1->json('conversation.id');

        // Bob starting conversation with Alice returns the SAME conversation (no duplicate)
        $c2 = $this->actingAs($this->bob)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->alice->id,
        ]);
        $c2->assertStatus(201);
        $this->assertEquals($convId, $c2->json('conversation.id'));
        $this->assertEquals(1, Conversation::where('type', 'general')->count());

        // Alice sends a message with client_temp_id idempotency
        $send1 = $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$convId}/messages", [
            'body'           => 'Hello Bob, ready to discuss?',
            'client_temp_id' => 'temp-uuid-1',
        ]);
        $send1->assertStatus(201)
            ->assertJsonPath('message.body', 'Hello Bob, ready to discuss?')
            ->assertJsonPath('message.delivered_at', null)
            ->assertJsonPath('message.read_at', null);

        // Re-sending same client_temp_id returns existing message without duplicating
        $sendDup = $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$convId}/messages", [
            'body'           => 'Hello Bob, ready to discuss?',
            'client_temp_id' => 'temp-uuid-1',
        ]);
        $sendDup->assertStatus(201);
        $this->assertEquals($send1->json('message.id'), $sendDup->json('message.id'));
        $this->assertEquals(1, Message::where('conversation_id', $convId)->count());

        Event::assertDispatched(ConnectMessageSent::class);

        // Alice's own unread count is 0; Bob's unread count is 1 + Notification created
        $aliceList = $this->actingAs($this->alice)->getJson('/api/connect/conversations');
        $this->assertEquals(0, $aliceList->json('total_unread'));

        $bobList = $this->actingAs($this->bob)->getJson('/api/connect/conversations');
        $this->assertEquals(1, $bobList->json('total_unread'));
        $this->assertDatabaseHas('notifications', [
            'user_id'      => $this->bob->id,
            'type'         => 'connect_message',
            'reference_id' => $convId,
            'is_read'      => false,
        ]);

        // Bob opens conversation -> confirms delivered_at, then marks read -> sets read_at & clears unread + notification
        $bobShow = $this->actingAs($this->bob)->getJson("/api/connect/conversations/{$convId}");
        $bobShow->assertStatus(200);
        $this->assertNotNull($bobShow->json('messages.0.delivered_at'));
        Event::assertDispatched(ConnectMessageDelivered::class);

        $msgId = $send1->json('message.id');
        $this->actingAs($this->bob)->postJson("/api/connect/conversations/{$convId}/read", [
            'message_id' => $msgId,
        ])->assertStatus(200)->assertJsonPath('unread_count', 0);

        Event::assertDispatched(ConnectMessagesRead::class);

        $msg = Message::find($msgId);
        $this->assertNotNull($msg->read_at);
        $this->assertDatabaseHas('notifications', [
            'user_id'      => $this->bob->id,
            'type'         => 'connect_message',
            'reference_id' => $convId,
            'is_read'      => true,
        ]);

        // Typing indicator endpoint dispatches ConnectTypingUpdated
        $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$convId}/typing", [
            'is_typing' => true,
        ])->assertStatus(200);
        Event::assertDispatched(ConnectTypingUpdated::class);
    }

    public function test_deal_conversation_stays_separate_and_blocks_non_parties(): void
    {
        // Create a general conversation first between Alice and Bob
        $genRes = $this->actingAs($this->alice)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->bob->id,
        ]);
        $genConvId = $genRes->json('conversation.id');

        // Create an escrow deal between Alice (buyer) and Bob (seller)
        $deal = app(DealService::class)->createDeal($this->alice, [
            'title'              => 'Escrow Website Redesign',
            'amount'             => '1000.00',
            'counterparty_email' => $this->bob->email,
            'initiator_role'     => 'buyer',
            'charge_payer'       => 'shared_50',
        ]);

        // Deal conversation automatically created & distinct from general conversation
        $dealConv = Conversation::where('type', 'deal')->where('deal_id', $deal->id)->first();
        $this->assertNotNull($dealConv);
        $this->assertNotEquals($genConvId, $dealConv->id);

        // Both Alice and Bob can access and message in deal conversation
        $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$dealConv->id}/messages", [
            'body' => 'Please share milestone 1.',
        ])->assertStatus(201);

        $this->actingAs($this->bob)->getJson("/api/connect/conversations/{$dealConv->id}")
            ->assertStatus(200)
            ->assertJsonPath('conversation.type', 'deal')
            ->assertJsonPath('conversation.deal.deal_id', $deal->deal_id);

        // Legacy deal workspace message endpoint also mirrors into Connect
        $this->actingAs($this->bob)->postJson("/api/deals/{$deal->id}/message", [
            'text' => 'Mirror check from workspace',
        ])->assertStatus(200);

        $this->assertDatabaseHas('messages', [
            'conversation_id' => $dealConv->id,
            'sender_id'       => $this->bob->id,
            'body'            => 'Mirror check from workspace',
        ]);

        // Unrelated user Charlie cannot access general or deal conversation (IDOR protection)
        $this->actingAs($this->charlie)->getJson("/api/connect/conversations/{$dealConv->id}")->assertStatus(403);
        $this->actingAs($this->charlie)->postJson("/api/connect/conversations/{$dealConv->id}/messages", ['body' => 'Hack'])->assertStatus(403);
        $this->actingAs($this->charlie)->getJson("/api/connect/conversations/{$genConvId}")->assertStatus(403);
        $this->actingAs($this->charlie)->postJson("/api/connect/conversations", ['deal_id' => $deal->id])->assertStatus(403);
    }

    public function test_attachments_upload_validation_and_private_streaming_authorization(): void
    {
        $convRes = $this->actingAs($this->alice)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->bob->id,
        ]);
        $convId = $convRes->json('conversation.id');

        // Dangerous PHP/SVG/EXE upload blocked
        $phpFile = UploadedFile::fake()->create('exploit.php', 10, 'application/x-php');
        $this->actingAs($this->alice)->post("/api/connect/conversations/{$convId}/messages", [
            'body'        => 'Bad file',
            'attachments' => [$phpFile],
        ], ['Accept' => 'application/json'])->assertStatus(422);

        $svgFile = UploadedFile::fake()->create('xss.svg', 10, 'image/svg+xml');
        $this->actingAs($this->alice)->post("/api/connect/conversations/{$convId}/messages", [
            'attachments' => [$svgFile],
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // Valid PDF upload succeeds on private disk
        $pdfFile = UploadedFile::fake()->create('contract.pdf', 200, 'application/pdf');
        $uploadRes = $this->actingAs($this->alice)->post("/api/connect/conversations/{$convId}/messages", [
            'body'        => 'Attached signed PDF.',
            'attachments' => [$pdfFile],
        ], ['Accept' => 'application/json']);

        $uploadRes->assertStatus(201);
        $attId = $uploadRes->json('message.attachments.0.id');
        $attachment = MessageAttachment::findOrFail($attId);

        Storage::disk('private')->assertExists($attachment->storage_path);
        $this->assertEquals('private', $attachment->storage_disk);

        // Participant Bob can download attachment with nosniff header
        $dlBob = $this->actingAs($this->bob)->get("/api/connect/attachments/{$attId}");
        $dlBob->assertStatus(200);
        $dlBob->assertHeader('X-Content-Type-Options', 'nosniff');

        // Unauthorized user Charlie is blocked (403)
        $this->actingAs($this->charlie)->get("/api/connect/attachments/{$attId}")->assertStatus(403);
    }

    public function test_broadcast_channel_authorization_enforces_participation_and_privacy(): void
    {
        config([
            'broadcasting.default' => 'reverb',
            'broadcasting.connections.reverb.key' => 'test-key',
            'broadcasting.connections.reverb.secret' => 'test-secret',
            'broadcasting.connections.reverb.app_id' => '123456',
            'broadcasting.connections.reverb.options.host' => '127.0.0.1',
            'broadcasting.connections.reverb.options.port' => 8080,
            'broadcasting.connections.reverb.options.scheme' => 'http',
            'broadcasting.connections.reverb.options.useTLS' => false,
        ]);
        \Illuminate\Support\Facades\Broadcast::forgetDrivers();
        require base_path('routes/channels.php');

        $convRes = $this->actingAs($this->alice)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->bob->id,
        ]);
        $convId = $convRes->json('conversation.id');

        // Participant Alice can authorize presence channel for her conversation
        $this->actingAs($this->alice)->postJson('/broadcasting/auth', [
            'socket_id'    => '1234.5678',
            'channel_name' => "presence-connect.conversation.{$convId}",
        ])->assertStatus(200);

        // Non-participant Charlie is denied (403)
        $this->actingAs($this->charlie)->postJson('/broadcasting/auth', [
            'socket_id'    => '1234.5678',
            'channel_name' => "presence-connect.conversation.{$convId}",
        ])->assertStatus(403);

        // Charlie cannot subscribe to Alice's private user channel
        $this->actingAs($this->charlie)->postJson('/broadcasting/auth', [
            'socket_id'    => '1234.5678',
            'channel_name' => "private-connect.user.{$this->alice->id}",
        ])->assertStatus(403);

        // Online presence channel denies user with show_online_status = false
        $this->actingAs($this->charlie)->postJson('/broadcasting/auth', [
            'socket_id'    => '1234.5678',
            'channel_name' => 'presence-connect.online',
        ])->assertStatus(403);
    }

    public function test_admin_oversight_rbac_interventions_and_audit_logging(): void
    {
        Event::fake([ConnectConversationUpdated::class, ConnectMessageSent::class]);

        // Create general conversation + deal conversation
        $genRes = $this->actingAs($this->alice)->postJson('/api/connect/conversations', [
            'recipient_id' => $this->bob->id,
        ]);
        $genConvId = $genRes->json('conversation.id');

        $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$genConvId}/messages", [
            'body' => 'Private customer discussion.',
        ])->assertStatus(201);

        $disputedDeal = app(DealService::class)->createDeal($this->alice, [
            'title'              => 'Disputed Deal Chat',
            'amount'             => '1500.00',
            'counterparty_email' => $this->bob->email,
            'initiator_role'     => 'buyer',
            'charge_payer'       => 'shared_50',
        ]);
        $disputedDeal->update(['status' => 'disputed']);
        $disputedConv = Conversation::where('deal_id', $disputedDeal->id)->firstOrFail();

        // 1. Regular user & editorial staff are strictly blocked (403)
        $this->actingAs($this->charlie)->getJson('/api/admin/connect/conversations')->assertStatus(403);
        $this->actingAs($this->editorial)->getJson('/api/admin/connect/conversations')->assertStatus(403);
        $this->actingAs($this->editorial)->getJson("/api/admin/connect/conversations/{$genConvId}")->assertStatus(403);

        // 2. Support staff can view disputed deal conversation ONLY (403 on general conversation & 403 on lock/notice)
        $this->actingAs($this->support)->getJson("/api/admin/connect/conversations/{$disputedConv->id}")->assertStatus(200);
        $this->actingAs($this->support)->getJson("/api/admin/connect/conversations/{$genConvId}")->assertStatus(403);
        $this->actingAs($this->support)->postJson("/api/admin/connect/conversations/{$disputedConv->id}/lock", [
            'reason' => 'Unauthorized attempt',
        ])->assertStatus(403);

        // 3. Co-admin cannot inspect root admin
        $this->actingAs($this->coAdmin)->getJson("/api/admin/connect/users/{$this->admin->id}/conversations")->assertStatus(403);

        // 4. Root admin inspects Alice's conversations -> audit log recorded
        $this->actingAs($this->admin)->getJson("/api/admin/connect/users/{$this->alice->id}/conversations")
            ->assertStatus(200)
            ->assertJsonCount(2, 'conversations');

        $this->assertDatabaseHas('communication_audit_logs', [
            'admin_id'       => $this->admin->id,
            'target_user_id' => $this->alice->id,
            'action'         => 'admin.connect.user_conversations_viewed',
        ]);

        // 5. Admin posts official attributable notice (NOT impersonating Alice or Bob)
        $noticeRes = $this->actingAs($this->admin)->postJson("/api/admin/connect/conversations/{$genConvId}/notice", [
            'body'   => 'Please keep all escrow settlement discussions inside MigratePay.',
            'reason' => 'Compliance reminder during investigation',
        ]);
        $noticeRes->assertStatus(201)
            ->assertJsonPath('message.type', 'admin_notice')
            ->assertJsonPath('message.sender_id', $this->admin->id);

        // 6. Admin locks conversation -> blocks subsequent customer messages (423)
        $this->actingAs($this->admin)->postJson("/api/admin/connect/conversations/{$genConvId}/lock", [
            'reason' => 'Suspected off-platform solicitation',
        ])->assertStatus(200)->assertJsonPath('conversation.status', 'locked');

        $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$genConvId}/messages", [
            'body' => 'Trying after lock',
        ])->assertStatus(423);

        // 7. Admin unlocks conversation -> customer can message again
        $this->actingAs($this->admin)->postJson("/api/admin/connect/conversations/{$genConvId}/unlock", [
            'reason' => 'Investigation cleared',
        ])->assertStatus(200)->assertJsonPath('conversation.status', 'active');

        $this->actingAs($this->alice)->postJson("/api/connect/conversations/{$genConvId}/messages", [
            'body' => 'Back online!',
        ])->assertStatus(201);

        // 8. Verify audit logs captured all administrative accesses & interventions
        $logsRes = $this->actingAs($this->admin)->getJson('/api/admin/connect/audit-logs');
        $logsRes->assertStatus(200);
        $actions = collect($logsRes->json('logs'))->pluck('action')->all();
        $this->assertContains('admin.connect.user_conversations_viewed', $actions);
        $this->assertContains('admin.connect.official_notice_posted', $actions);
        $this->assertContains('admin.connect.conversation_locked', $actions);
        $this->assertContains('admin.connect.conversation_unlocked', $actions);
        $this->assertGreaterThanOrEqual(4, CommunicationAuditLog::count());
    }
}
