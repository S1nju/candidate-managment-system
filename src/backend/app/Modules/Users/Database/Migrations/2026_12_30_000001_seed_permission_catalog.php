<?php

use App\Modules\Users\Support\Permissions;
use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Replaces the unused "documents" permissions with the enforced catalogue.
 *
 * Before this, every non-admin role could do what a recruiter does, so each
 * existing non-admin role is given that default set: nobody loses access.
 */
return new class extends Migration
{
    private const LEGACY = [
        'view documents',
        'create documents',
        'edit documents',
        'delete documents',
        'sign documents',
        'reject documents',
    ];

    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Permission::whereIn('name', self::LEGACY)->get()->each->delete();

        foreach (Permissions::all() as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }

        foreach (Role::where('guard_name', 'web')->get() as $role) {
            $role->syncPermissions(
                $role->name === 'admin' ? Permissions::all() : Permissions::defaults()
            );
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Permission::whereIn('name', Permissions::all())->get()->each->delete();

        foreach (self::LEGACY as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
