<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Forms\Models\LibraryDocument;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    protected $fillable = ['company_id', 'name', 'default_auto_library_document_id', 'default_vdi_library_document_id'];

    /** The company selling this product: "Free" of GOVAD is not "Free" of JUSTCOST. */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** AUTO grid pre-selected when this product is enabled in an agency. */
    public function defaultAutoGrid(): BelongsTo
    {
        return $this->belongsTo(LibraryDocument::class, 'default_auto_library_document_id');
    }

    /** VDI grid pre-selected when this product is enabled in an agency. */
    public function defaultVdiGrid(): BelongsTo
    {
        return $this->belongsTo(LibraryDocument::class, 'default_vdi_library_document_id');
    }

    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }
}
