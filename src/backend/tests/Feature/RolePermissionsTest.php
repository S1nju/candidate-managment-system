<?php

use App\Models\User;
use App\Modules\Candidates\Models\Candidate;
use App\Modules\Users\Support\Permissions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

function userWithRole(string $name, array $permissions = []): User
{
    $role = Role::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
    $role->syncPermissions($permissions);

    return User::factory()->create()->assignRole($role);
}

test('the permission catalogue is seeded by migration', function () {
    expect(\Spatie\Permission\Models\Permission::pluck('name')->sort()->values()->all())
        ->toBe(collect(Permissions::all())->sort()->values()->all());
});

test('a role without candidates.view cannot list candidates', function () {
    Sanctum::actingAs(userWithRole('Comptabilité', [Permissions::AUDIT_VIEW]));

    $this->getJson('/api/candidates')->assertForbidden();
    $this->getJson('/api/audit-logs')->assertOk();
});

test('a role only gets the actions it was granted', function () {
    Sanctum::actingAs(userWithRole('Lecture seule', [Permissions::CANDIDATES_VIEW, Permissions::CATALOG_VIEW]));

    $this->getJson('/api/candidates')->assertOk();
    $this->getJson('/api/form-sections')->assertOk();
    $this->postJson('/api/agencies', ['name' => 'Lyon'])->assertForbidden();
    $this->getJson('/api/audit-logs')->assertForbidden();
    $this->getJson('/api/admin/users')->assertForbidden();
    $this->postJson('/api/admin/roles', ['name' => 'Nouveau'])->assertForbidden();
});

test('the current user payload exposes resolved abilities', function () {
    Sanctum::actingAs(userWithRole('Recruteur', [Permissions::CANDIDATES_VIEW, Permissions::CANDIDATES_SIGN]));

    $this->getJson('/api/user')
        ->assertOk()
        ->assertJsonPath('abilities', [Permissions::CANDIDATES_VIEW, Permissions::CANDIDATES_SIGN]);
});

test('admin holds every permission without explicit grants', function () {
    Sanctum::actingAs(userWithRole('admin'));

    $this->getJson('/api/audit-logs')->assertOk();
    $this->getJson('/api/user')->assertJsonCount(count(Permissions::all()), 'abilities');
});

test('a role manager can create and edit a role with chosen permissions', function () {
    Sanctum::actingAs(userWithRole('RH', [Permissions::ROLES_MANAGE]));

    $id = $this->postJson('/api/admin/roles', [
        'name' => 'Agence Lyon',
        'permissions' => [Permissions::CANDIDATES_VIEW],
    ])->assertCreated()->json('id');

    $this->putJson("/api/admin/roles/{$id}", [
        'name' => 'Agence Lyon Part-Dieu',
        'permissions' => [Permissions::CANDIDATES_VIEW, Permissions::CANDIDATES_SIGN],
    ])->assertOk()->assertJsonPath('name', 'Agence Lyon Part-Dieu');

    expect(Role::findById($id, 'web')->permissions->pluck('name')->sort()->values()->all())
        ->toBe([Permissions::CANDIDATES_SIGN, Permissions::CANDIDATES_VIEW]);
});

test('unknown permissions are rejected', function () {
    Sanctum::actingAs(userWithRole('admin'));

    $this->postJson('/api/admin/roles', ['name' => 'X', 'permissions' => ['delete everything']])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('permissions.0');
});

test('system roles cannot be renamed and admin keeps every permission', function () {
    Sanctum::actingAs(userWithRole('admin'));
    $admin = Role::findByName('admin', 'web');

    $this->putJson("/api/admin/roles/{$admin->id}", ['name' => 'boss'])->assertUnprocessable();

    $this->putJson("/api/admin/roles/{$admin->id}", ['permissions' => []])->assertOk();
    expect($admin->fresh()->permissions)->toHaveCount(count(Permissions::all()));
});

test('the roles list returns permissions and user counts under sanctum', function () {
    Sanctum::actingAs(userWithRole('Gestion rôles', [Permissions::ROLES_MANAGE]));
    User::factory()->create()->assignRole('Gestion rôles');

    $this->getJson('/api/admin/roles')
        ->assertOk()
        ->assertJsonFragment(['name' => 'Gestion rôles', 'users_count' => 2])
        ->assertJsonPath('0.permissions', fn ($permissions) => is_array($permissions));
});

test('an agency can only be linked to a custom role', function () {
    Sanctum::actingAs(userWithRole('Siège', [Permissions::AGENCIES_MANAGE]));
    $agency = \App\Modules\Catalog\Models\Agency::create(['name' => 'Nancy']);
    $manager = Role::create(['name' => 'Nancy', 'guard_name' => 'web']);
    $admin = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);

    $this->putJson("/api/agencies/{$agency->id}", ['role_id' => $admin->id])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('role_id');

    $this->putJson("/api/agencies/{$agency->id}", ['role_id' => $manager->id])->assertOk();
    expect($agency->fresh()->role_id)->toBe($manager->id);
});

test('uploaded documents only open for users who can see the candidate', function () {
    \Illuminate\Support\Facades\Storage::fake('secure');
    \Illuminate\Support\Facades\Storage::disk('secure')->put('form_uploads/rib-nancy.pdf', 'rib');
    \Illuminate\Support\Facades\Storage::disk('secure')->put('form_uploads/rib-lyon.pdf', 'rib');

    $nancyManager = userWithRole('Nancy', [Permissions::CANDIDATES_VIEW]);
    $lyonManager = userWithRole('Lyon', [Permissions::CANDIDATES_VIEW]);
    $agency = \App\Modules\Catalog\Models\Agency::create(['name' => 'Nancy', 'role_id' => Role::findByName('Nancy')->id]);
    $lyonAgency = \App\Modules\Catalog\Models\Agency::create(['name' => 'Lyon', 'role_id' => Role::findByName('Lyon')->id]);

    $candidate = Candidate::create([
        'name' => 'Jeanne', 'email' => 'jeanne@example.com', 'contract_status' => 'pending', 'agency_id' => $agency->id,
        'data' => ['rib' => ['path' => 'form_uploads/rib-nancy.pdf', 'name' => 'rib.pdf', 'type' => 'application/pdf']],
    ]);
    Candidate::create([
        'name' => 'Paul', 'email' => 'paul@example.com', 'contract_status' => 'pending', 'agency_id' => $lyonAgency->id,
        'data' => ['rib' => ['path' => 'form_uploads/rib-lyon.pdf', 'name' => 'rib.pdf', 'type' => 'application/pdf']],
    ]);
    $url = fn (string $path) => "/api/candidates/{$candidate->id}/files?path=".urlencode($path);

    Sanctum::actingAs($nancyManager);
    $this->get($url('form_uploads/rib-nancy.pdf'))->assertOk();
    // Another candidate's file can't be reached through a candidate the user can see.
    $this->get($url('form_uploads/rib-lyon.pdf'))->assertNotFound();
    // The old raw-path endpoint is gone.
    $this->get('/api/candidates/files?path='.urlencode('form_uploads/rib-lyon.pdf'))->assertClientError();

    Sanctum::actingAs($lyonManager);
    $this->get($url('form_uploads/rib-nancy.pdf'))->assertForbidden();
});

test('all documents of a candidate download as one zip, for users who can see the candidate', function () {
    \Illuminate\Support\Facades\Storage::fake('secure');
    \Illuminate\Support\Facades\Storage::disk('secure')->put('form_uploads/a.pdf', 'rib');
    \Illuminate\Support\Facades\Storage::disk('secure')->put('form_uploads/b.jpg', 'id');

    $nancyManager = userWithRole('Nancy', [Permissions::CANDIDATES_VIEW]);
    $lyonManager = userWithRole('Lyon', [Permissions::CANDIDATES_VIEW]);
    $agency = \App\Modules\Catalog\Models\Agency::create(['name' => 'Nancy', 'role_id' => Role::findByName('Nancy')->id]);

    $candidate = Candidate::create([
        'name' => 'Jeanne Dupont', 'email' => 'jeanne@example.com', 'contract_status' => 'pending', 'agency_id' => $agency->id,
        'data' => [
            'rib' => ['path' => 'form_uploads/a.pdf', 'name' => 'scan.PDF', 'type' => 'application/pdf', 'label' => 'RIB complet'],
            'identity_document' => ['path' => 'form_uploads/b.jpg', 'name' => 'IMG_1.jpg', 'type' => 'image/jpeg', 'label' => "Pièce d'identité / passeport"],
            'city' => 'Nancy',
        ],
    ]);

    Sanctum::actingAs($nancyManager);
    $response = $this->get("/api/candidates/{$candidate->id}/files/archive")->assertOk();
    expect($response->headers->get('content-disposition'))->toContain('Documents - Jeanne Dupont.zip');

    $zip = new ZipArchive;
    $zip->open($response->getFile()->getPathname());
    $names = collect(range(0, $zip->numFiles - 1))->map(fn ($i) => $zip->getNameIndex($i))->sort()->values()->all();
    expect($names)->toBe(["Pièce d'identité passeport.jpg", 'RIB complet.pdf'])
        ->and($zip->getFromName('RIB complet.pdf'))->toBe('rib');
    $zip->close();

    Sanctum::actingAs($lyonManager);
    $this->get("/api/candidates/{$candidate->id}/files/archive")->assertForbidden();
});
