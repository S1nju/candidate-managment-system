<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Company;
use App\Modules\Forms\Http\Requests\ContractPreviewRequest;
use App\Modules\Forms\Models\FormContract;
use App\Modules\Forms\Models\GeneratedContract;
use App\Modules\Forms\Services\ContractGenerationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Contract templates owned by a company. Pricing grids are not configured
 * here: they come from the offers the candidate picked (see Offer::gridFor).
 */
class CompanyContractController extends Controller
{
    public function index(Company $company)
    {
        return response()->json($company->contracts);
    }

    public function store(Request $request, Company $company)
    {
        $validated = $request->validate($this->rules(true));

        $contract = $company->contracts()->create([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'template_path' => $request->file('template')->store('form_contracts', 'secure'),
            'placeholders' => $validated['placeholders'] ?? [],
            'annex_rules' => [],
            'font_family' => $validated['font_family'] ?? null,
            'font_size' => $validated['font_size'] ?? null,
            'order' => $validated['order'] ?? 0,
            'work_status' => $validated['work_status'] ?? null,
        ]);

        return response()->json($contract, 201);
    }

    public function show(Company $company, string $id)
    {
        return response()->json($this->find($company, $id));
    }

    public function update(Request $request, Company $company, string $id)
    {
        $contract = $this->find($company, $id);
        $validated = $request->validate($this->rules(false));
        unset($validated['template']);

        if ($request->hasFile('template')) {
            if ($contract->template_path) {
                Storage::disk('secure')->delete($contract->template_path);
            }
            $validated['template_path'] = $request->file('template')->store('form_contracts', 'secure');
        }

        $contract->update($validated);

        return response()->json($contract);
    }

    public function destroy(Company $company, string $id)
    {
        $contract = $this->find($company, $id);

        if (GeneratedContract::where('form_contract_id', $contract->id)->exists()) {
            return response()->json([
                'message' => 'Ce contrat a déjà été généré pour des candidats : remplacez son fichier au lieu de le supprimer.',
            ], 422);
        }

        if ($contract->template_path) {
            Storage::disk('secure')->delete($contract->template_path);
        }

        $contract->delete();

        return response()->json(['message' => 'Contract deleted successfully']);
    }

    public function downloadTemplate(Company $company, string $id)
    {
        $contract = $this->find($company, $id);

        if (! Storage::disk('secure')->exists($contract->template_path)) {
            abort(404, 'Template file not found.');
        }

        return Storage::disk('secure')->download(
            $contract->template_path,
            $contract->name.'.'.pathinfo($contract->template_path, PATHINFO_EXTENSION)
        );
    }

    /** Render the contract with an unsaved layout and sample values. */
    public function preview(ContractPreviewRequest $request, Company $company, string $id, ContractGenerationService $generator)
    {
        $contract = $this->find($company, $id);
        $validated = $request->validated();

        return response($generator->generatePreview($contract, $validated['placeholders'], array_filter($validated['samples'], 'is_string')), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="apercu.pdf"',
        ]);
    }

    protected function find(Company $company, string $id): FormContract
    {
        return FormContract::where('company_id', $company->id)->findOrFail($id);
    }

    protected function rules(bool $creating): array
    {
        return [
            'name' => [$creating ? 'required' : 'sometimes', 'string', 'max:255'],
            'description' => 'nullable|string',
            'template' => [$creating ? 'required' : 'nullable', 'file', 'mimes:pdf,docx', 'max:5120'],
            'placeholders' => 'nullable|array',
            'font_family' => ['nullable', 'string', Rule::in(FormContract::FONT_FAMILIES)],
            'font_size' => 'nullable|integer|min:6|max:36',
            'order' => 'integer',
            // AUTO or VDI candidates only; null = both.
            'work_status' => ['nullable', Rule::in(\App\Modules\Catalog\Services\FormSectionService::STATUSES)],
        ];
    }
}
