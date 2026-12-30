<?php

use App\Models\User;
use App\Modules\Candidates\Models\Candidate;
use App\Modules\Catalog\Models\Agency;
use App\Modules\Catalog\Models\Company;
use App\Modules\Catalog\Models\Offer;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Services\FormSectionService;
use App\Modules\Forms\Models\Form;
use App\Modules\Forms\Models\FormContract;
use App\Modules\Forms\Models\LibraryDocument;
use App\Modules\Forms\Services\ContractGenerationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('secure');
    Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);

    // PDF rendering is covered elsewhere; here we only check which contracts are produced.
    $this->mock(ContractGenerationService::class, function ($mock) {
        $mock->shouldReceive('generateForCandidate')->andReturnNull();
    });

    $this->form = Form::create(['title' => 'Questionnaire VDI', 'status' => 'active', 'created_by' => User::factory()->create()->id]);
    $this->form->fields()->createMany([
        ['type' => 'text', 'label' => 'Nom', 'name' => 'name', 'order' => 1, 'page' => 1],
        ['type' => 'email', 'label' => 'Email', 'name' => 'email', 'order' => 2, 'page' => 1],
    ]);

    $this->freeGrid = LibraryDocument::create(['name' => 'Grille Free', 'file_path' => 'library/free.pdf', 'original_filename' => 'free.pdf', 'size' => 1]);
    $this->bouyguesGrid = LibraryDocument::create(['name' => 'Grille Bouygues', 'file_path' => 'library/bouygues.pdf', 'original_filename' => 'bouygues.pdf', 'size' => 1]);

    $this->winback = Company::create(['name' => 'Winback']);
    $this->govad = Company::create(['name' => 'GoVad']);
    foreach ([$this->winback, $this->govad] as $company) {
        FormContract::create([
            'company_id' => $company->id,
            'name' => 'Contrat '.$company->name,
            'template_path' => 'form_contracts/'.$company->name.'.pdf',
            'placeholders' => [],
            'annex_rules' => [],
        ]);
    }

    // "Free" sold by Winback and "Free" sold by GoVad are two distinct products.
    $this->free = Product::create(['company_id' => $this->winback->id, 'name' => 'Free', 'default_auto_library_document_id' => $this->freeGrid->id]);
    $this->bouygues = Product::create(['company_id' => $this->winback->id, 'name' => 'Bouygues', 'default_auto_library_document_id' => $this->bouyguesGrid->id]);
    $this->govadFree = Product::create(['company_id' => $this->govad->id, 'name' => 'Free', 'default_auto_library_document_id' => $this->freeGrid->id]);

    $this->montpellier = Agency::create(['name' => 'Montpellier', 'form_id' => $this->form->id]);
});

function syncMatrix(Agency $agency, array $cells)
{
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    return test()->putJson("/api/agencies/{$agency->id}/offers", ['offers' => $cells]);
}

test('admin builds an agency matrix and removed cells are soft deleted', function () {
    syncMatrix($this->montpellier, [
        ['company_id' => $this->winback->id, 'product_id' => $this->free->id, 'vdi_library_document_id' => $this->freeGrid->id],
        ['company_id' => $this->winback->id, 'product_id' => $this->bouygues->id, 'vdi_library_document_id' => $this->bouyguesGrid->id],
        ['company_id' => $this->govad->id, 'product_id' => $this->govadFree->id, 'vdi_library_document_id' => $this->freeGrid->id],
    ])->assertOk()->assertJsonCount(3, 'offers');

    syncMatrix($this->montpellier, [
        ['company_id' => $this->winback->id, 'product_id' => $this->free->id, 'vdi_library_document_id' => $this->freeGrid->id],
    ])->assertOk()->assertJsonCount(1, 'offers');

    expect(Offer::onlyTrashed()->count())->toBe(2);

    // Ticking a cell again restores it instead of hitting the unique index.
    syncMatrix($this->montpellier, [
        ['company_id' => $this->govad->id, 'product_id' => $this->govadFree->id, 'vdi_library_document_id' => null],
    ])->assertOk()->assertJsonCount(1, 'offers');

    expect(Offer::withTrashed()->count())->toBe(3);
});

test('a product is created for one company and its name is unique within that company', function () {
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    $this->postJson('/api/products', ['name' => 'Free'])->assertUnprocessable()->assertJsonValidationErrors('company_id');
    $this->postJson('/api/products', ['company_id' => $this->winback->id, 'name' => 'Free'])
        ->assertUnprocessable()->assertJsonValidationErrors('name');

    $justcost = Company::create(['name' => 'JUSTCOST']);
    $this->postJson('/api/products', ['company_id' => $justcost->id, 'name' => 'Free'])
        ->assertCreated()
        ->assertJsonPath('company.name', 'JUSTCOST');

    expect(Product::where('name', 'Free')->count())->toBe(3);

    // A product already offered in an agency cannot switch company.
    Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->bouygues->id]);
    $this->putJson("/api/products/{$this->bouygues->id}", ['company_id' => $justcost->id])->assertUnprocessable();
});

test('the matrix rejects a product paired with another company', function () {
    syncMatrix($this->montpellier, [
        ['company_id' => $this->govad->id, 'product_id' => $this->free->id, 'vdi_library_document_id' => null],
    ])->assertUnprocessable()->assertJsonValidationErrors('offers.0.product_id');

    expect(Offer::count())->toBe(0);
});

/** Supporting documents of both statuses (only those of the picked status are kept). */
function documents(): array
{
    $pdf = fn (string $name) => UploadedFile::fake()->create($name, 20, 'application/pdf');

    return [
        'identity_document' => $pdf('cni.pdf'),
        'id_photo' => UploadedFile::fake()->create('IMG_0001.HEIC', 20, 'image/heic'),
        'rib' => $pdf('rib.pdf'),
        'social_security_card' => $pdf('vitale.pdf'),
        'proof_of_address' => $pdf('domicile.pdf'),
        'inpi_document' => $pdf('inpi.pdf'),
    ];
}

function applicant(array $overrides = []): array
{
    return array_replace_recursive([
        'fields' => documents() + [
            'gender' => 'Madame', 'last_name' => 'Martin', 'first_name' => 'Jeanne',
            'dob' => '1990-04-12', 'birth_place' => 'Lyon', 'nationality' => 'Française',
            'address' => '1 rue de la Paix', 'postal_code' => '34000', 'city' => 'Montpellier',
            'phone' => '0600000000', 'email' => 'jeanne@example.com',
            'social_security_number' => '290046912345678',
        ],
        'work_status' => 'vdi',
    ], $overrides);
}

test('agency link shows base, status sections and offers grouped by company', function () {
    Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);
    Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->bouygues->id]);
    Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->govad->id, 'product_id' => $this->govadFree->id]);

    $section = app(FormSectionService::class)->offerSection($this->winback, $this->free);
    $section->fields()->create(['type' => 'text', 'label' => 'IMEI', 'name' => 'imei', 'order' => 1, 'page' => 1]);

    $this->getJson("/api/public/forms/{$this->montpellier->uuid}")
        ->assertOk()
        ->assertJsonPath('agency.name', 'Montpellier')
        ->assertJsonCount(11, 'fields')
        ->assertJsonPath('statuses.auto.fields.0.name', 'siret')
        ->assertJsonPath('statuses.vdi.fields.0.name', 'social_security_number')
        ->assertJsonPath('offers.0.company.name', 'GoVad')
        ->assertJsonCount(0, 'offers.0.products.0.fields')
        ->assertJsonPath('offers.1.company.name', 'Winback')
        ->assertJsonPath('offers.1.products.1.name', 'Free')
        ->assertJsonPath('offers.1.products.1.fields.0.name', 'imei');
});

test('candidate picking offers from two companies gets one contract per company with its grids', function () {
    $winbackFree = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id, 'vdi_library_document_id' => $this->freeGrid->id]);
    $winbackBouygues = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->bouygues->id, 'vdi_library_document_id' => $this->bouyguesGrid->id]);
    $govadFree = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->govad->id, 'product_id' => $this->govadFree->id, 'vdi_library_document_id' => $this->freeGrid->id]);

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant([
        'offer_ids' => [$winbackFree->id, $winbackBouygues->id, $govadFree->id],
    ]))->assertCreated();

    $candidate = Candidate::firstWhere('email', 'jeanne@example.com');

    expect($candidate->agency_id)->toBe($this->montpellier->id)
        ->and($candidate->name)->toBe('Jeanne Martin')
        ->and($candidate->work_status)->toBe('vdi')
        ->and($candidate->social_security_number)->toBe('290046912345678')
        ->and($candidate->form_id)->toBe(app(FormSectionService::class)->section('base')->id)
        ->and($candidate->recruitment_city)->toBe('Montpellier')
        ->and($candidate->offers)->toHaveCount(3);

    $contracts = $candidate->contractDefinitions();
    expect($contracts->pluck('name')->all())->toBe(['Contrat GoVad', 'Contrat Winback']);

    $service = new ContractGenerationService;
    $winbackGrids = $service->resolveAnnexDocuments($candidate, $contracts->firstWhere('company_id', $this->winback->id));
    $govadGrids = $service->resolveAnnexDocuments($candidate, $contracts->firstWhere('company_id', $this->govad->id));

    expect($winbackGrids->pluck('name')->all())->toBe(['Grille Bouygues', 'Grille Free'])
        ->and($govadGrids->pluck('name')->all())->toBe(['Grille Free']);
});

test('the status section is validated and only its answers are kept', function () {
    $offer = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant([
        'work_status' => 'auto', 'fields' => ['siret' => '123'], 'offer_ids' => [$offer->id],
    ]))->assertUnprocessable()->assertJsonValidationErrors('fields.siret');

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant([
        'work_status' => 'both', 'offer_ids' => [$offer->id],
    ]))->assertUnprocessable()->assertJsonValidationErrors('work_status');

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant([
        'work_status' => 'auto', 'fields' => ['siret' => '12345678901234'], 'offer_ids' => [$offer->id],
    ]))->assertCreated();

    $candidate = Candidate::firstWhere('email', 'jeanne@example.com');

    expect($candidate->data['siret'])->toBe('12345678901234')
        ->and($candidate->data)->not->toHaveKey('social_security_number')
        ->and($candidate->social_security_number)->toBeNull();
});

test('a company contract is chosen by the candidate status', function () {
    FormContract::where('company_id', $this->winback->id)->update(['work_status' => 'vdi', 'name' => 'Contrat Winback VDI']);
    FormContract::create([
        'company_id' => $this->winback->id, 'work_status' => 'auto', 'name' => 'Contrat Winback AUTO',
        'template_path' => 'form_contracts/winback-auto.pdf', 'placeholders' => [], 'annex_rules' => [],
    ]);
    $offer = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);

    $auto = Candidate::createWithOffers(['name' => 'A', 'email' => 'a@example.com', 'contract_status' => 'pending', 'work_status' => 'auto', 'offer_ids' => [$offer->id]]);
    $vdi = Candidate::createWithOffers(['name' => 'V', 'email' => 'v@example.com', 'contract_status' => 'pending', 'work_status' => 'vdi', 'offer_ids' => [$offer->id]]);

    expect($auto->contractDefinitions()->pluck('name')->all())->toBe(['Contrat Winback AUTO'])
        ->and($vdi->contractDefinitions()->pluck('name')->all())->toBe(['Contrat Winback VDI']);
});

test('the pricing grid follows the candidate contract type', function () {
    $offer = Offer::create([
        'agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id,
        'auto_library_document_id' => $this->freeGrid->id, 'vdi_library_document_id' => $this->bouyguesGrid->id,
    ]);

    $auto = Candidate::createWithOffers(['name' => 'A', 'email' => 'a@example.com', 'contract_status' => 'pending', 'work_status' => 'auto', 'offer_ids' => [$offer->id]]);
    $vdi = Candidate::createWithOffers(['name' => 'V', 'email' => 'v@example.com', 'contract_status' => 'pending', 'work_status' => 'vdi', 'offer_ids' => [$offer->id]]);
    $unknown = Candidate::createWithOffers(['name' => 'U', 'email' => 'u@example.com', 'contract_status' => 'pending', 'offer_ids' => [$offer->id]]);

    $service = new ContractGenerationService;
    $contract = FormContract::firstWhere('company_id', $this->winback->id);

    expect($service->resolveAnnexDocuments($auto, $contract)->pluck('name')->all())->toBe(['Grille Free'])
        ->and($service->resolveAnnexDocuments($vdi, $contract)->pluck('name')->all())->toBe(['Grille Bouygues'])
        ->and($service->resolveAnnexDocuments($unknown, $contract)->pluck('name')->all())->toBe(['Grille Free']);
});

test('offer answers fill only the contract of their company', function () {
    $winbackFree = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);
    $govadFree = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->govad->id, 'product_id' => $this->govadFree->id]);

    $sections = app(FormSectionService::class);
    $sections->offerSection($this->winback, $this->free)->fields()->create([
        'type' => 'text', 'label' => 'Code vendeur', 'name' => 'seller_code', 'order' => 1, 'page' => 1,
        'validation_rules' => ['required' => true],
    ]);
    $sections->offerSection($this->govad, $this->govadFree)->fields()->create([
        'type' => 'text', 'label' => 'Code vendeur', 'name' => 'seller_code', 'order' => 1, 'page' => 1,
    ]);

    $payload = applicant(['offer_ids' => [$winbackFree->id, $govadFree->id]]);

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors("offer_fields.{$winbackFree->id}.seller_code");

    $payload['offer_fields'] = [
        $winbackFree->id => ['seller_code' => 'WB-42'],
        $govadFree->id => ['seller_code' => 'GV-7'],
    ];
    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", $payload)->assertCreated();

    $candidate = Candidate::firstWhere('email', 'jeanne@example.com');
    $mapping = [
        ['source' => 'form_field', 'field_name' => 'seller_code', 'placeholder' => 'code'],
        ['source' => 'form_field', 'field_name' => 'last_name', 'placeholder' => 'nom'],
    ];
    $service = new ContractGenerationService;

    foreach (['Winback' => 'WB-42', 'GoVad' => 'GV-7'] as $company => $code) {
        $contract = FormContract::firstWhere('name', 'Contrat '.$company);
        expect($service->resolvePlaceholders($candidate, $mapping, $contract))->toMatchArray(['code' => $code, 'nom' => 'Martin']);
    }

    expect($candidate->data)->not->toHaveKey('seller_code');
});

test('admin opens the questions of a product for a company', function () {
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    $this->getJson('/api/form-sections')
        ->assertOk()
        ->assertJsonPath('sections.0.kind', 'base')
        ->assertJsonPath('sections.0.fields_count', 11)
        ->assertJsonPath('duplicates', []);

    $formId = $this->postJson("/api/companies/{$this->winback->id}/products/{$this->free->id}/section")
        ->assertOk()->json('form_id');

    expect($this->postJson("/api/companies/{$this->winback->id}/products/{$this->free->id}/section")->json('form_id'))->toBe($formId);

    Form::find($formId)->fields()->create(['type' => 'text', 'label' => 'Email', 'name' => 'email', 'order' => 1, 'page' => 1]);

    $this->getJson("/api/companies/{$this->winback->id}/product-sections")
        ->assertOk()
        ->assertJsonPath('1.name', 'Free')
        ->assertJsonPath('1.form_id', $formId)
        ->assertJsonPath('1.fields_count', 1)
        ->assertJsonPath('0.form_id', null);

    $this->getJson('/api/form-sections')->assertJsonPath('duplicates.0.name', 'email');

    // Sections stay out of the standalone forms list and the core ones cannot be deleted.
    expect(collect($this->getJson('/api/forms')->json())->pluck('kind')->filter()->all())->toBe([]);
    $this->deleteJson('/api/forms/'.app(FormSectionService::class)->section('base')->id)->assertUnprocessable();
});

test('removing an offer from the matrix keeps the candidate contracts', function () {
    $offer = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id, 'vdi_library_document_id' => $this->freeGrid->id]);

    $candidate = Candidate::createWithOffers([
        'name' => 'Paul', 'email' => 'paul@example.com', 'form_id' => $this->form->id,
        'agency_id' => $this->montpellier->id, 'contract_status' => 'pending', 'offer_ids' => [$offer->id],
    ]);

    $offer->delete();

    expect($candidate->fresh()->contractDefinitions()->pluck('name')->all())->toBe(['Contrat Winback']);
});

test('submitting an offer of another agency is rejected', function () {
    $paris = Agency::create(['name' => 'Paris', 'form_id' => $this->form->id]);
    $parisOffer = Offer::create(['agency_id' => $paris->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant([
        'offer_ids' => [$parisOffer->id],
    ]))->assertUnprocessable()->assertJsonValidationErrors('offer_ids.0');

    $this->postJson("/api/public/forms/{$this->montpellier->uuid}/submit", applicant())->assertUnprocessable()->assertJsonValidationErrors('offer_ids');

    expect(Candidate::count())->toBe(0);
});

test('recruiters only see candidates of agencies bound to their role', function () {
    $team = Role::firstOrCreate(['name' => 'team-montpellier', 'guard_name' => 'web']);
    $this->montpellier->update(['role_id' => $team->id]);

    $mine = Candidate::create(['name' => 'A', 'email' => 'a@example.com', 'agency_id' => $this->montpellier->id, 'contract_status' => 'pending']);
    Candidate::create(['name' => 'B', 'email' => 'b@example.com', 'contract_status' => 'pending']);

    $recruiter = User::factory()->create();
    $recruiter->assignRole($team);

    expect(Candidate::visibleToRoles($recruiter->roles()->pluck('id'))->pluck('id')->all())->toBe([$mine->id]);
});

test('status documents are required, type-checked and stored with their label', function () {
    $offer = Offer::create(['agency_id' => $this->montpellier->id, 'company_id' => $this->winback->id, 'product_id' => $this->free->id]);
    $url = "/api/public/forms/{$this->montpellier->uuid}/submit";

    // VDI: social security card and proof of address are required, not the INPI document.
    $payload = applicant(['offer_ids' => [$offer->id]]);
    unset($payload['fields']['proof_of_address'], $payload['fields']['inpi_document']);
    $this->postJson($url, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('fields.proof_of_address')
        ->assertJsonMissingValidationErrors('fields.inpi_document');

    // The RIB is a PDF only: no Word document, no picture.
    $payload = applicant(['offer_ids' => [$offer->id]]);
    $payload['fields']['rib'] = UploadedFile::fake()->create('rib.docx', 20, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    $this->postJson($url, $payload)->assertUnprocessable()->assertJsonValidationErrors('fields.rib');
    $payload['fields']['rib'] = UploadedFile::fake()->create('rib.jpg', 20, 'image/jpeg');
    $this->postJson($url, $payload)->assertUnprocessable()->assertJsonValidationErrors('fields.rib');

    // AUTO: INPI required, URSSAF vigilance optional, VDI documents not asked.
    $payload = applicant(['work_status' => 'auto', 'fields' => ['siret' => '12345678901234'], 'offer_ids' => [$offer->id]]);
    unset($payload['fields']['social_security_card'], $payload['fields']['proof_of_address']);
    $this->postJson($url, $payload)->assertCreated();

    $data = Candidate::firstWhere('email', 'jeanne@example.com')->data;
    expect($data)->toHaveKeys(['identity_document', 'id_photo', 'rib', 'inpi_document'])
        ->not->toHaveKeys(['social_security_card', 'proof_of_address'])
        ->and($data['rib']['label'])->toBe('RIB complet');
    Storage::disk('secure')->assertExists($data['inpi_document']['path']);
});
