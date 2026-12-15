<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    public function index()
    {
        return response()->json(
            Product::with(['defaultAutoGrid:id,name', 'defaultVdiGrid:id,name', 'company:id,name,color'])
                ->withCount('offers')
                ->orderBy('name')
                ->get()
        );
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'company_id' => 'required|integer|exists:companies,id',
            'name' => [
                'required', 'string', 'max:255',
                Rule::unique('products', 'name')->where('company_id', $request->input('company_id')),
            ],
            'default_auto_library_document_id' => 'nullable|integer|exists:library_documents,id',
            'default_vdi_library_document_id' => 'nullable|integer|exists:library_documents,id',
        ], $this->messages());

        return response()->json($this->present(Product::create($validated)), 201);
    }

    public function update(Request $request, Product $product)
    {
        $companyId = $request->input('company_id', $product->company_id);

        $validated = $request->validate([
            'company_id' => 'sometimes|required|integer|exists:companies,id',
            'name' => [
                'sometimes', 'required', 'string', 'max:255',
                Rule::unique('products', 'name')->where('company_id', $companyId)->ignore($product->id),
            ],
            'default_auto_library_document_id' => 'nullable|integer|exists:library_documents,id',
            'default_vdi_library_document_id' => 'nullable|integer|exists:library_documents,id',
        ], $this->messages());

        if ((int) $companyId !== (int) $product->company_id && $product->offers()->withTrashed()->exists()) {
            return response()->json([
                'message' => 'Ce produit est déjà proposé dans des agences : créez un nouveau produit pour l\'autre société.',
            ], 422);
        }

        $product->update($validated);

        return response()->json($this->present($product));
    }

    public function destroy(Product $product)
    {
        if ($product->offers()->withTrashed()->whereHas('candidates')->exists()) {
            return response()->json([
                'message' => 'Ce produit a déjà des candidats : retirez-le des agences au lieu de le supprimer.',
            ], 422);
        }

        $product->delete();

        return response()->json(['message' => 'Product deleted successfully']);
    }

    protected function present(Product $product): Product
    {
        return $product->load(['defaultAutoGrid:id,name', 'defaultVdiGrid:id,name', 'company:id,name,color'])->loadCount('offers');
    }

    protected function messages(): array
    {
        return ['name.unique' => 'Cette société a déjà un produit portant ce nom.'];
    }
}
