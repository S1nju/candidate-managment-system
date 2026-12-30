<?php

namespace Database\Seeders;

use App\Modules\Users\Support\Permissions;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (Permissions::all() as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        Role::firstOrCreate(['name' => 'admin'])->syncPermissions(Permissions::all());
        Role::firstOrCreate(['name' => 'worker'])->syncPermissions(Permissions::defaults());

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
