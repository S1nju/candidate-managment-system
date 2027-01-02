<?php

use App\Models\User;
use App\Modules\Catalog\Models\Agency;
use App\Modules\Catalog\Services\AgencyPosterService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);
});

test('any agency, including a newly created one, gets an A4 poster PDF', function () {
    config(['app.frontend_url' => 'https://app.example.test']);
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    $agency = Agency::create(['name' => 'Limeil-Brévannes', 'status' => 'active']);

    $response = $this->get("/api/agencies/{$agency->id}/poster");

    $response->assertOk()
        ->assertHeader('Content-Type', 'application/pdf')
        ->assertHeader('Content-Disposition', 'attachment; filename="affiche-agence-limeil-brevannes.pdf"');
    expect($response->getContent())->toStartWith('%PDF-');
});

test('the poster is not available to guests', function () {
    $agency = Agency::create(['name' => 'Nancy', 'status' => 'active']);

    $this->getJson("/api/agencies/{$agency->id}/poster")->assertUnauthorized();
});

test('the poster only shows the city, everything before the first " - "', function () {
    $posters = app(AgencyPosterService::class);

    expect($posters->cityName('Clermont-Ferrand - Marine et Julien'))->toBe('Clermont-Ferrand')
        ->and($posters->cityName('Limeil-Brévannes - Paul'))->toBe('Limeil-Brévannes')
        ->and($posters->cityName('Nancy - Jean - Luc'))->toBe('Nancy')
        ->and($posters->cityName('Saint-Étienne'))->toBe('Saint-Étienne');
});
