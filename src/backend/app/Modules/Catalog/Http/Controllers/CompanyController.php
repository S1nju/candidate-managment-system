<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Company;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CompanyController extends Controller
{
    public function index()
    {
        return response()->json(
            Company::withCount(['contracts', 'offers'])->orderBy('name')->get()
        );
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255|unique:companies,name',
            'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        ]);

        return response()->json(Company::create($validated), 201);
    }

    public function show(Company $company)
    {
        return response()->json($company->load('contracts'));
    }

    public function update(Request $request, Company $company)
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255', Rule::unique('companies', 'name')->ignore($company->id)],
            'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        ]);

        $company->update($validated);

        return response()->json($company);
    }

    public function destroy(Company $company)
    {
        if ($company->offers()->withTrashed()->whereHas('candidates')->exists()) {
            return response()->json([
                'message' => 'Cette société a déjà des candidats : retirez-la des agences au lieu de la supprimer.',
            ], 422);
        }

        $company->delete();

        return response()->json(['message' => 'Company deleted successfully']);
    }
}
