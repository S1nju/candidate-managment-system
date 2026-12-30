<?php

namespace App\Modules\Catalog\Services;

use App\Modules\Catalog\Models\Agency;
use App\Modules\Catalog\Models\Company;
use App\Modules\Catalog\Models\CompanyProduct;
use App\Modules\Catalog\Models\Product;
use App\Modules\Forms\Models\Form;
use Illuminate\Support\Collection;

/**
 * Sections the agency questionnaire is assembled from (see the
 * create_form_sections migration): base → auto|vdi → one per picked offer.
 */
class FormSectionService
{
    public const KINDS = ['base', 'auto', 'vdi', 'offer'];

    public const STATUSES = ['auto', 'vdi'];

    /** Create base / auto / vdi with their default fields when missing. */
    public function ensureCoreSections(): void
    {
        foreach (['base', 'auto', 'vdi'] as $kind) {
            $this->section($kind);
        }
    }

    /** The base, auto or vdi section (created with default fields if missing). */
    public function section(string $kind): Form
    {
        $form = Form::with('fields')->where('kind', $kind)->first();

        if ($form) {
            return $form;
        }

        $definition = $this->defaults()[$kind];

        $form = Form::create([
            'title' => $definition['title'],
            'status' => 'active',
            'kind' => $kind,
            'kyc_enabled' => false,
            'created_by' => null,
        ]);

        foreach ($definition['fields'] as $order => $field) {
            $form->fields()->create([
                'page' => 1,
                'page_title' => $order === 0 ? $definition['page_title'] : null,
                'type' => $field['type'],
                'label' => $field['label'],
                'name' => $field['name'],
                'validation_rules' => $field['rules'],
                'options' => $field['rules']['options'] ?? null,
                'order' => $order,
            ]);
        }

        return $form->load('fields');
    }

    /** Questions specific to "$product sold for $company" (created empty on demand). */
    public function offerSection(Company $company, Product $product): Form
    {
        $pair = CompanyProduct::firstOrCreate([
            'company_id' => $company->id,
            'product_id' => $product->id,
        ]);

        if (! $pair->form) {
            $pair->form()->associate(Form::create([
                'title' => $company->name.' — '.$product->name,
                'status' => 'active',
                'kind' => 'offer',
                'kyc_enabled' => false,
                'created_by' => null,
            ]))->save();
        }

        return $pair->form->load('fields');
    }

    /**
     * Field names shared by sections that feed the same contract: the base
     * with any other section, or a status section with an offer section.
     * The later section would overwrite the earlier value in the contract.
     *
     * @return array<int, array{name: string, sections: array<int, string>}>
     */
    public function duplicateFieldNames(): array
    {
        $sections = Form::with('fields:id,form_id,name')
            ->whereIn('kind', self::KINDS)
            ->get();

        $usage = [];
        foreach ($sections as $section) {
            foreach ($section->fields->pluck('name')->unique() as $name) {
                $usage[$name][] = $section;
            }
        }

        $duplicates = [];
        foreach ($usage as $name => $forms) {
            $kinds = collect($forms)->pluck('kind');
            $clash = ($kinds->contains('base') && $kinds->count() > 1)
                || ($kinds->contains('offer') && $kinds->intersect(self::STATUSES)->isNotEmpty());

            if ($clash) {
                $duplicates[] = [
                    'name' => $name,
                    'sections' => collect($forms)->pluck('title')->values()->all(),
                ];
            }
        }

        return $duplicates;
    }

    /** Everything the public apply page needs to render an agency link. */
    public function publicPayload(Agency $agency): array
    {
        $base = $this->section('base');

        return [
            'id' => $base->id,
            'uuid' => $agency->uuid,
            'title' => $agency->name,
            'status' => $agency->status,
            'kyc_enabled' => $agency->kyc_enabled,
            'agency' => ['uuid' => $agency->uuid, 'name' => $agency->name],
            'fields' => $base->fields->values(),
            'statuses' => collect(self::STATUSES)->mapWithKeys(fn ($kind) => [
                $kind => [
                    'title' => $this->section($kind)->title,
                    'fields' => $this->section($kind)->fields->values(),
                ],
            ]),
            'offers' => $this->groupOffersByCompany($agency),
        ];
    }

    /**
     * Section fields of each picked offer, keyed by offer id.
     *
     * @return Collection<int, Collection<int, \App\Modules\Forms\Models\FormField>>
     */
    public function offerFields(Agency $agency, array $offerIds): Collection
    {
        $sections = $this->offerSectionsByPair();

        return $agency->offers()
            ->whereIn('id', $offerIds)
            ->get()
            ->mapWithKeys(fn ($offer) => [
                $offer->id => $sections->get($offer->company_id.'-'.$offer->product_id)?->fields ?? collect(),
            ]);
    }

    /** @return Collection<string, Form> keyed "companyId-productId" */
    protected function offerSectionsByPair(): Collection
    {
        return CompanyProduct::with('form.fields')
            ->whereNotNull('form_id')
            ->get()
            ->mapWithKeys(fn ($pair) => [$pair->company_id.'-'.$pair->product_id => $pair->form]);
    }

    protected function groupOffersByCompany(Agency $agency): array
    {
        $sections = $this->offerSectionsByPair();

        return $agency->offers()
            ->with(['company:id,name,color', 'product:id,name'])
            ->get()
            ->groupBy('company_id')
            ->map(fn ($offers) => [
                'company' => $offers->first()->company->only(['id', 'name', 'color']),
                'products' => $offers
                    ->sortBy(fn ($offer) => $offer->product->name)
                    ->map(fn ($offer) => [
                        'offer_id' => $offer->id,
                        'name' => $offer->product->name,
                        'fields' => $sections->get($offer->company_id.'-'.$offer->product_id)?->fields->values() ?? [],
                    ])
                    ->values()
                    ->all(),
            ])
            ->sortBy(fn ($group) => $group['company']['name'])
            ->values()
            ->all();
    }

    /**
     * Supporting documents the candidate uploads in the auto / vdi section.
     * Shared ones are repeated in both: only one status section is filled.
     *
     * @return array<int, array{name: string, label: string, type: string, rules: array}>
     */
    public function documentFields(string $kind): array
    {
        $file = fn (string $accept, bool $required = true) => ['required' => $required, 'accept' => $accept];
        // "image/*" lets phones offer the camera and the photo library, and
        // covers iPhone HEIC and Android pictures (see PublicFormController).
        $pdfOrImage = 'image/*,.pdf';

        $shared = [
            ['name' => 'identity_document', 'label' => "Pièce d'identité (CNI, passeport ou titre de séjour) en cours de validité, en couleur", 'type' => 'file', 'rules' => $file($pdfOrImage)],
            ['name' => 'id_photo', 'label' => 'Photo sur fond blanc', 'type' => 'file', 'rules' => $file('image/*')],
            ['name' => 'rib', 'label' => 'RIB complet', 'type' => 'file', 'rules' => $file('.pdf')],
        ];

        return match ($kind) {
            'vdi' => [...$shared,
                ['name' => 'social_security_card', 'label' => 'Carte de sécurité sociale', 'type' => 'file', 'rules' => $file($pdfOrImage)],
                ['name' => 'proof_of_address', 'label' => 'Justificatif de domicile', 'type' => 'file', 'rules' => $file($pdfOrImage)],
            ],
            'auto' => [...$shared,
                ['name' => 'inpi_document', 'label' => 'Document de création INPI valide', 'type' => 'file', 'rules' => $file($pdfOrImage)],
                ['name' => 'urssaf_vigilance', 'label' => 'Attestation de vigilance à jour (si société déjà créée)', 'type' => 'file', 'rules' => $file($pdfOrImage, required: false)],
            ],
            default => [],
        };
    }

    /** Default content of the core sections. */
    protected function defaults(): array
    {
        $required = fn (array $extra = []) => array_merge(['required' => true], $extra);
        $choice = fn (array $options) => ['required' => true, 'options' => $options];

        return [
            'base' => [
                'title' => 'Informations personnelles',
                'page_title' => 'Informations personnelles',
                'fields' => [
                    ['name' => 'gender', 'label' => 'Civilité', 'type' => 'radio', 'rules' => $choice(['Monsieur', 'Madame'])],
                    ['name' => 'last_name', 'label' => 'Nom', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'first_name', 'label' => 'Prénom(s)', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'dob', 'label' => 'Date de naissance', 'type' => 'date', 'rules' => $required()],
                    ['name' => 'birth_place', 'label' => 'Lieu de naissance', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'nationality', 'label' => 'Nationalité', 'type' => 'radio', 'rules' => $choice(['Française', 'Étrangère'])],
                    ['name' => 'address', 'label' => 'Numéro et rue', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'postal_code', 'label' => 'Code postal', 'type' => 'text', 'rules' => $required([
                        'pattern' => '^[0-9]{5}$',
                        'pattern_message' => 'Le code postal doit comporter 5 chiffres.',
                    ])],
                    ['name' => 'city', 'label' => 'Ville', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'phone', 'label' => 'Téléphone', 'type' => 'text', 'rules' => $required()],
                    ['name' => 'email', 'label' => 'Adresse e-mail', 'type' => 'email', 'rules' => $required()],
                ],
            ],
            'auto' => [
                'title' => 'Statut AUTO',
                'page_title' => 'Statut auto-entrepreneur',
                'fields' => [
                    ['name' => 'siret', 'label' => 'Numéro SIRET', 'type' => 'text', 'rules' => $required([
                        'pattern' => '^[0-9]{14}$',
                        'pattern_message' => 'Le numéro SIRET doit comporter 14 chiffres.',
                    ])],
                    ...$this->documentFields('auto'),
                ],
            ],
            'vdi' => [
                'title' => 'Statut VDI',
                'page_title' => 'Statut VDI',
                'fields' => [
                    ['name' => 'social_security_number', 'label' => 'Numéro de sécurité sociale', 'type' => 'text', 'rules' => $required([
                        'pattern' => '^[12][0-9]{14}$',
                        'pattern_message' => 'Le numéro de sécurité sociale doit comporter 15 chiffres (clé comprise).',
                    ])],
                    ...$this->documentFields('vdi'),
                ],
            ],
        ];
    }
}
