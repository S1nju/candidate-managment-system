<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Users\Support\Permissions;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Create Roles
        $adminRole = Role::firstOrCreate(['name' => 'admin']);
        $workerRole = Role::firstOrCreate(['name' => 'worker']);

        // Permission rows are created by the Users module migration.
        $adminRole->syncPermissions(Permissions::all());
        $workerRole->syncPermissions(Permissions::defaults());

        // Create Admin User
        $admin = User::firstOrCreate(
            ['email' => 'admin@signme.com'],
            [
                'name' => 'Admin User',
                'password' => bcrypt('password'),
            ]
        );
        $admin->assignRole($adminRole);

        // Create Worker User
        $worker = User::firstOrCreate(
            ['email' => 'worker@signme.com'],
            [
                'name' => 'Worker User',
                'password' => bcrypt('password'),
            ]
        );
        $worker->assignRole($workerRole);
    }
}
