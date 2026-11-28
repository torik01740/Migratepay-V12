<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'admin@migratepay.com'],
            [
                'user_id_string' => 'ADM-0001',
                'name' => 'MigratePay Admin',
                'username' => 'admin',
                'password' => Hash::make('Faitor@911'),
                'role' => 'admin',
                'status' => 'Active',
                'verification_status' => 'VERIFIED',
                'email_verified_at' => now(),
            ]
        );
    }
}
