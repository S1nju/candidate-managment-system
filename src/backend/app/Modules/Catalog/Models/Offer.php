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

    protected $fillable = ['agency_id', 'company_id', 'product_id', 'library_document_id'];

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

    public function grid(): BelongsTo
    {
        return $this->belongsTo(LibraryDocument::class, 'library_document_id');
    }

    public function candidates(): BelongsToMany
    {
        return $this->belongsToMany(Candidate::class);
    }
}
