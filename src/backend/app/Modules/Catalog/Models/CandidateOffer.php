<?php

namespace App\Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Relations\Pivot;

/** A candidate's pick of an offer, with their answers to its section. */
class CandidateOffer extends Pivot
{
    protected $table = 'candidate_offer';

    protected $casts = [
        'data' => 'array',
    ];
}
