<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Company;
use App\Modules\Catalog\Models\CompanyProduct;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Services\FormSectionService;
use Illuminate\Http\JsonResponse;

/** Admin entry points to the questionnaire sections (edited in the form editor). */
class FormSectionController extends Controller
{
    public function __construct(protected FormSectionService $sections) {}

    /** Base / AUTO / VDI sections, plus field names clashing between sections. */
    public function index(): JsonResponse
    {
        return response()->json([
            'sections' => collect(['base', 'auto', 'vdi'])->map(function ($kind) {
                $form = $this->sections->section($kind);

                return [
                    'kind' => $kind,
                    'id' => $form->id,
                    'title' => $form->title,
                    'fields_count' => $form->fields->count(),
                    'fields' => $form->fields->map->only(['name', 'label'])->values(),
                ];
            })->values(),
            'duplicates' => $this->sections->duplicateFieldNames(),
        ]);
    }

    /** Every product of this company with its section, if any. */
    public function productSections(Company $company): JsonResponse
    {
        $pairs = CompanyProduct::with('form.fields:id,form_id,name,label')
            ->where('company_id', $company->id)
            ->get()
            ->keyBy('product_id');

        return response()->json($company->products()->get(['id', 'name'])->map(fn ($product) => [
            'product_id' => $product->id,
            'name' => $product->name,
            'form_id' => $pairs->get($product->id)?->form_id,
            'fields_count' => $pairs->get($product->id)?->form?->fields->count() ?? 0,
            'fields' => $pairs->get($product->id)?->form?->fields->map->only(['name', 'label'])->values() ?? [],
        ]));
    }

    /** Get or create the section of $product sold for $company. */
    public function ensureProductSection(Company $company, Product $product): JsonResponse
    {
        abort_unless((int) $product->company_id === (int) $company->id, 404);

        return response()->json(['form_id' => $this->sections->offerSection($company, $product)->id]);
    }
}
