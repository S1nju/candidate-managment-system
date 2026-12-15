<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Candidates\Models\Candidate;
use App\Modules\Forms\Models\LibraryDocument;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One cell of an agency's matrix: "Montpellier sells Free for Winback",
 * with the pricing grid appended to the Winback contract.
 */
class Offer extends Model
{
    use SoftDeletes;

    protected $fillable = ['agency_id', 'company_id', 'product_id', 'auto_library_document_id', 'vdi_library_document_id'];

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** Pricing grid appended to the contract of an AUTO candidate. */
    public function autoGrid(): BelongsTo
    {
        return $this->belongsTo(LibraryDocument::class, 'auto_library_document_id');
    }

    /** Pricing grid appended to the contract of a VDI candidate. */
    public function vdiGrid(): BelongsTo
    {
        return $this->belongsTo(LibraryDocument::class, 'vdi_library_document_id');
    }

    /**
     * The grid matching a candidate's contract type. Without a known type,
     * fall back to whichever grid is configured (AUTO first).
     */
    public function gridFor(?string $workStatus): ?LibraryDocument
    {
        return match ($workStatus) {
            'auto' => $this->autoGrid,
            'vdi' => $this->vdiGrid,
            default => $this->autoGrid ?? $this->vdiGrid,
        };
    }

    public function candidates(): BelongsToMany
    {
        return $this->belongsToMany(Candidate::class);
    }
}
