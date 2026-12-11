<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Forms\Models\Form;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * "Free sold for Winback", agency-independent: holds the questions specific
 * to that pair (a Form of kind "offer"), asked in every agency offering it.
 */
class CompanyProduct extends Model
{
    protected $fillable = ['company_id', 'product_id', 'form_id'];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function form(): BelongsTo
    {
        return $this->belongsTo(Form::class);
    }
}
