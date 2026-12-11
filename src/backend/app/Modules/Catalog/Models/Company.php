<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Forms\Models\FormContract;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    protected $fillable = ['name', 'color'];

    /** Contract template(s) a candidate signs for this company. */
    public function contracts(): HasMany
    {
        return $this->hasMany(FormContract::class)->orderBy('order');
    }

    /** Products this company sells (each with its own grid and questions). */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class)->orderBy('name');
    }

    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }
}
