<?php

use App\Models\User;
use App\Modules\Catalog\Models\Company;
use App\Modules\Forms\Models\FormContract;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('secure');

    $template = new TCPDF;
    $template->setPrintHeader(false);
    $template->setPrintFooter(false);
    $template->AddPage();
    $template->Write(0, 'Contrat de test');
    Storage::disk('secure')->put('form_contracts/test.pdf', $template->Output('', 'S'));

    $this->company = Company::create(['name' => 'Winback']);
    $this->contract = FormContract::create([
        'company_id' => $this->company->id,
        'name' => 'Contrat Winback',
        'template_path' => 'form_contracts/test.pdf',
        'placeholders' => [],
        'annex_rules' => [],
    ]);

    Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);
});

test('admin previews an unsaved contract layout as a PDF', function () {
    $response = $this->postJson("/api/companies/{$this->company->id}/contracts/{$this->contract->id}/preview", [
        'placeholders' => [
            ['placeholder' => 'last_name', 'source' => 'form_field', 'field_type' => 'text', 'position' => ['x' => 20, 'y' => 30, 'page' => 1]],
            ['placeholder' => 'signature_abc', 'source' => 'system', 'field_type' => 'image', 'position' => ['x' => 70, 'y' => 80, 'width' => 25, 'height' => 8, 'page' => 1]],
            ['placeholder' => 'not_placed', 'source' => 'form_field'],
        ],
        'samples' => ['last_name' => 'Nom', 'signature_abc' => 'Signature du candidat'],
    ]);

    $response->assertOk()->assertHeader('Content-Type', 'application/pdf');
    expect(substr($response->getContent(), 0, 4))->toBe('%PDF');

    // The preview never touches the saved layout.
    expect($this->contract->fresh()->placeholders)->toBe([]);
});

test('preview rejects positions outside the page', function () {
    $this->postJson("/api/companies/{$this->company->id}/contracts/{$this->contract->id}/preview", [
        'placeholders' => [['placeholder' => 'x', 'position' => ['x' => 150, 'y' => 30, 'page' => 1]]],
        'samples' => [],
    ])->assertUnprocessable()->assertJsonValidationErrors('placeholders.0.position.x');
});
