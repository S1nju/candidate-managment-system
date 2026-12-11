<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Moves the existing "one form per company" setup onto the catalog:
 *
 * - every non-draft form owning contracts becomes a company, and its contract
 *   templates are attached to that company (form_id is kept for the legacy
 *   candidates, who keep signing the exact same contracts);
 * - every product named in the annex rules becomes a product, its grid
 *   becoming the product's default grid;
 * - every city found on candidates becomes an agency, using the questionnaire
 *   of the form most used there, with the company × product cells those
 *   candidates actually picked pre-ticked.
 *
 * Idempotent: rows are matched by name before being created.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        $companyByForm = $this->migrateCompanies($now);
        $productIds = $this->migrateProducts($now);
        $this->migrateAgencies($now, $companyByForm, $productIds);
    }

    public function down(): void
    {
        // The schema migration's down() drops every catalog table.
    }

    /**
     * @return array<int, int> form id => company id
     */
    private function migrateCompanies($now): array
    {
        $forms = DB::table('forms')
            ->where('status', '!=', 'draft')
            ->whereExists(fn ($q) => $q->from('form_contracts')->whereColumn('form_contracts.form_id', 'forms.id'))
            ->orderBy('id')
            ->get();

        $companyByForm = [];
        foreach ($forms as $form) {
            $name = trim($form->title);
            $companyId = DB::table('companies')->where('name', $name)->value('id')
                ?? DB::table('companies')->insertGetId([
                    'name' => $name,
                    'color' => $form->color ?: '#3b82f6',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

            DB::table('form_contracts')
                ->where('form_id', $form->id)
                ->whereNull('company_id')
                ->update(['company_id' => $companyId]);

            $companyByForm[$form->id] = $companyId;
        }

        return $companyByForm;
    }

    /**
     * @return array<string, int> lower-cased product name => product id
     */
    private function migrateProducts($now): array
    {
        $rules = DB::table('form_contracts')
            ->join('forms', 'forms.id', '=', 'form_contracts.form_id')
            ->where('forms.status', '!=', 'draft')
            ->pluck('form_contracts.annex_rules');

        foreach ($rules as $json) {
            foreach (json_decode($json ?? '[]', true) ?: [] as $rule) {
                $name = trim((string) ($rule['value'] ?? ''));
                if ($name === '' || DB::table('products')->where('name', $name)->exists()) {
                    continue;
                }

                $gridId = $rule['document_ids'][0] ?? null;
                if ($gridId && ! DB::table('library_documents')->where('id', $gridId)->exists()) {
                    $gridId = null;
                }

                DB::table('products')->insert([
                    'name' => $name,
                    'default_library_document_id' => $gridId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        return DB::table('products')->pluck('id', 'name')
            ->mapWithKeys(fn ($id, $name) => [mb_strtolower($name) => $id])
            ->all();
    }

    /**
     * @param  array<int, int>  $companyByForm
     * @param  array<string, int>  $productIds
     */
    private function migrateAgencies($now, array $companyByForm, array $productIds): void
    {
        $candidates = DB::table('candidates')
            ->select('id', 'form_id', 'agency_id', 'recruitment_city', 'data')
            ->get();

        $byCity = [];
        foreach ($candidates as $candidate) {
            $data = json_decode($candidate->data ?? '[]', true) ?: [];
            $city = trim((string) ($candidate->recruitment_city ?: ($data['ville'] ?? $data['city'] ?? '')));
            if ($city === '') {
                continue;
            }

            $key = mb_strtolower($city);
            $byCity[$key]['name'] ??= $city;
            $byCity[$key]['candidates'][] = ['candidate' => $candidate, 'data' => $data];
        }

        foreach ($byCity as $group) {
            $formIds = collect($group['candidates'])->pluck('candidate.form_id')->filter();
            $formId = $formIds->countBy()->sortDesc()->keys()->first();
            $form = $formId ? DB::table('forms')->find($formId) : null;

            $agencyId = DB::table('agencies')->where('name', $group['name'])->value('id')
                ?? DB::table('agencies')->insertGetId([
                    'uuid' => (string) Str::uuid(),
                    'name' => $group['name'],
                    'status' => 'active',
                    'form_id' => $form?->id,
                    'role_id' => $form?->role_id,
                    'kyc_enabled' => (bool) ($form?->kyc_enabled ?? false),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

            foreach ($group['candidates'] as ['candidate' => $candidate, 'data' => $data]) {
                if (! $candidate->agency_id) {
                    DB::table('candidates')->where('id', $candidate->id)->update(['agency_id' => $agencyId]);
                }

                $companyId = $companyByForm[$candidate->form_id] ?? null;
                if (! $companyId) {
                    continue;
                }

                foreach ($this->pickedProducts($data) as $productName) {
                    $productId = $productIds[mb_strtolower($productName)] ?? null;
                    if (! $productId) {
                        continue;
                    }

                    $exists = DB::table('offers')
                        ->where(['agency_id' => $agencyId, 'company_id' => $companyId, 'product_id' => $productId])
                        ->exists();

                    if (! $exists) {
                        DB::table('offers')->insert([
                            'agency_id' => $agencyId,
                            'company_id' => $companyId,
                            'product_id' => $productId,
                            'library_document_id' => DB::table('products')->where('id', $productId)->value('default_library_document_id'),
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            }
        }
    }

    /**
     * Product answers were stored as "Free", "Free,Bouygues" or ["Free"].
     *
     * @return array<int, string>
     */
    private function pickedProducts(array $data): array
    {
        $values = [];
        foreach ($data as $key => $value) {
            if (! preg_match('/^produit/i', (string) $key)) {
                continue;
            }
            $items = is_array($value) ? $value : explode(',', (string) $value);
            foreach ($items as $item) {
                if (is_string($item) && trim($item) !== '') {
                    $values[] = trim($item);
                }
            }
        }

        return array_values(array_unique($values));
    }
};
