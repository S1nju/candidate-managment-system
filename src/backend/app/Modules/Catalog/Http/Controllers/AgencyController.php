<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Agency;
use App\Modules\Catalog\Models\Offer;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Services\AgencyPosterService;
use App\Modules\Users\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AgencyController extends Controller
{
    public function index()
    {
        return response()->json(
            Agency::with(['form:id,title', 'role:id,name'])
                ->withCount(['offers', 'candidates'])
                ->orderBy('name')
                ->get()
        );
    }

    public function store(Request $request)
    {
        $agency = Agency::create($this->validateAgency($request));

        return response()->json($this->loadAgency($agency), 201);
    }

    public function show(Agency $agency)
    {
        return response()->json($this->loadAgency($agency));
    }

    /**
     * A4 recruiting poster (PDF) with the agency's QR code, generated on the
     * fly so every agency, new ones included, always has one.
     */
    public function poster(Agency $agency, AgencyPosterService $posters)
    {
        $filename = 'affiche-agence-'.(Str::slug($agency->name) ?: $agency->id).'.pdf';

        return response($posters->render($agency), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function update(Request $request, Agency $agency)
    {
        $agency->update($this->validateAgency($request, $agency));

        return response()->json($this->loadAgency($agency));
    }

    public function destroy(Agency $agency)
    {
        if ($agency->candidates()->exists()) {
            return response()->json([
                'message' => 'Cette agence a déjà des candidats : désactivez-la au lieu de la supprimer.',
            ], 422);
        }

        $agency->delete();

        return response()->json(['message' => 'Agency deleted successfully']);
    }

    /**
     * Replace the agency's company × product matrix in one go.
     *
     * Cells that disappear are soft-deleted (candidates who picked them keep
     * their contracts); cells that come back are restored.
     */
    public function syncOffers(Request $request, Agency $agency)
    {
        $validated = $request->validate([
            'offers' => 'present|array',
            'offers.*.company_id' => 'required|integer|exists:companies,id',
            'offers.*.product_id' => 'required|integer|exists:products,id',
            'offers.*.auto_library_document_id' => 'nullable|integer|exists:library_documents,id',
            'offers.*.vdi_library_document_id' => 'nullable|integer|exists:library_documents,id',
        ]);

        // A product is sold by one company: reject cells pairing it with another.
        $owners = Product::whereIn('id', collect($validated['offers'])->pluck('product_id'))->pluck('company_id', 'id');
        foreach ($validated['offers'] as $i => $cell) {
            if ((int) $owners->get($cell['product_id']) !== (int) $cell['company_id']) {
                throw ValidationException::withMessages([
                    "offers.$i.product_id" => 'Ce produit n\'appartient pas à cette société.',
                ]);
            }
        }

        DB::transaction(function () use ($agency, $validated) {
            $existing = Offer::withTrashed()
                ->where('agency_id', $agency->id)
                ->get()
                ->keyBy(fn (Offer $offer) => $offer->company_id.'-'.$offer->product_id);

            $kept = [];
            foreach ($validated['offers'] as $cell) {
                $key = $cell['company_id'].'-'.$cell['product_id'];
                $kept[$key] = true;

                $offer = $existing->get($key) ?? new Offer([
                    'agency_id' => $agency->id,
                    'company_id' => $cell['company_id'],
                    'product_id' => $cell['product_id'],
                ]);

                $offer->auto_library_document_id = $cell['auto_library_document_id'] ?? null;
                $offer->vdi_library_document_id = $cell['vdi_library_document_id'] ?? null;
                $offer->deleted_at = null;
                $offer->save();
            }

            $existing
                ->reject(fn (Offer $offer, string $key) => isset($kept[$key]) || $offer->trashed())
                ->each(fn (Offer $offer) => $offer->delete());
        });

        return response()->json($this->loadAgency($agency));
    }

    protected function validateAgency(Request $request, ?Agency $agency = null): array
    {
        $required = $agency ? 'sometimes' : 'required';

        return $request->validate([
            'name' => [$required, 'string', 'max:255', Rule::unique('agencies', 'name')->ignore($agency?->id)],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
            'form_id' => 'nullable|integer|exists:forms,id',
            // Only custom (manager) roles: admin already sees everything, worker is a generic staff role.
            'role_id' => ['nullable', 'integer', Rule::exists('roles', 'id')->whereNotIn('name', Permissions::SYSTEM_ROLES)],
            'kyc_enabled' => 'sometimes|boolean',
        ]);
    }

    protected function loadAgency(Agency $agency): Agency
    {
        return $agency->load([
            'form:id,title',
            'role:id,name',
            'offers.company:id,name,color',
            'offers.product:id,name',
            'offers.autoGrid:id,name',
            'offers.vdiGrid:id,name',
        ])->loadCount('candidates');
    }
}
