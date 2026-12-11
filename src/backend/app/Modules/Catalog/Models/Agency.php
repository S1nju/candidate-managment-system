<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Candidates\Models\Candidate;
use App\Modules\Forms\Models\Form;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Permission\Models\Role;

/**
 * A recruiting agency (one per city). Its public link shows the agency's
 * questionnaire plus the offers (company + product) available there.
 */
class Agency extends Model
{
    use HasUuids;

    protected $fillable = ['name', 'status', 'form_id', 'role_id', 'kyc_enabled'];

    protected $casts = [
        'kyc_enabled' => 'boolean',
    ];

    public function uniqueIds(): array
    {
        return ['uuid'];
    }

    public function form(): BelongsTo
    {
        return $this->belongsTo(Form::class);
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }

    public function candidates(): HasMany
    {
        return $this->hasMany(Candidate::class);
    }
}
