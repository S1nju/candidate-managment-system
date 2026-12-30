<?php

namespace App\Modules\Users\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Users\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleController extends Controller
{
    /**
     * Display a listing of the roles.
     */
    public function index()
    {
        return response()->json(
            Role::with('permissions')->orderBy('name')->get()->map(fn (Role $role) => $this->withUsersCount($role))
        );
    }

    /**
     * Store a newly created role in storage.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|unique:roles,name|max:255',
            'permissions' => 'array',
            'permissions.*' => ['string', Rule::in(Permissions::all())],
        ]);

        $role = Role::create(['name' => $validated['name'], 'guard_name' => 'web']);
        $role->syncPermissions($validated['permissions'] ?? []);

        return response()->json($this->present($role), 201);
    }

    /**
     * Display the specified role.
     */
    public function show(Role $role)
    {
        return response()->json($this->present($role));
    }

    /**
     * Update the specified role in storage.
     */
    public function update(Request $request, Role $role)
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255|unique:roles,name,'.$role->id,
            'permissions' => 'sometimes|array',
            'permissions.*' => ['string', Rule::in(Permissions::all())],
        ]);

        $isSystem = in_array($role->name, Permissions::SYSTEM_ROLES, true);

        if (isset($validated['name']) && $validated['name'] !== $role->name) {
            if ($isSystem) {
                return response()->json(['message' => 'System roles cannot be renamed'], 422);
            }
            $role->update(['name' => $validated['name']]);
        }

        if (array_key_exists('permissions', $validated)) {
            // Admin always keeps every permission so nobody can lock themselves out.
            $role->syncPermissions($role->name === 'admin' ? Permissions::all() : $validated['permissions']);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json($this->present($role));
    }

    /**
     * Remove the specified role from storage.
     */
    public function destroy(Role $role)
    {
        if (in_array($role->name, Permissions::SYSTEM_ROLES, true)) {
            return response()->json(['message' => 'Cannot delete system roles'], 403);
        }

        if ($role->users()->count() > 0) {
            return response()->json(['message' => 'Cannot delete role assigned to users'], 422);
        }

        $role->delete();

        return response()->json(['message' => 'Role deleted successfully']);
    }

    private function present(Role $role): Role
    {
        return $this->withUsersCount($role->load('permissions'));
    }

    /**
     * withCount('users') can't be used here: under auth:sanctum the default guard is
     * "sanctum" (no user provider), so Spatie can't resolve the users model for the
     * subquery. Counting on the instance uses the role's own guard_name instead.
     */
    private function withUsersCount(Role $role): Role
    {
        return $role->setAttribute('users_count', $role->users()->count());
    }
}
