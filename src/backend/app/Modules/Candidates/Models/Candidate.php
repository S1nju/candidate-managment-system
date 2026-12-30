<?php

namespace App\Modules\Candidates\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Candidate extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'email',
        'phone',
        'position',
        'gender',
        'nationality',
        'dob',
        'address',
        'social_security_number',
        'emergency_phone',
        'recruitment_city',
        'animator_name',
        'product_justcost',
        'contract_type',
        'start_date',
        'signature_id',
        'cv_url',
        'data',
        'contract_status',
        'contract_url',
        'contract_path',
        'form_id',
        'agency_id',
        'work_status',
        'assigned_to',
        'didit_session_id',
        'version',
        'contract_signed_at',
        'signed_by_user_id',
        'signing_in_progress_by',
        'signing_started_at',
        'signing_session_id',
        'last_ping_at',
        'signing_token',
        'sent_for_signature_at',
        'signed_by_candidate_at',
    ];

    protected $casts = [
        'dob' => 'date',
        'start_date' => 'date',
        'data' => 'array',
        'skills' => 'array',
        'education' => 'array',
        'contract_signed_at' => 'datetime',
        'signing_started_at' => 'datetime',
        'last_ping_at' => 'datetime',
        'sent_for_signature_at' => 'datetime',
        'signed_by_candidate_at' => 'datetime',
    ];

    /**
     * "Prénom Nom": the first name lives in the dynamic form data (key like "prénom(s)").
     */
    public function getDisplayNameAttribute(): string
    {
        $lastName = trim((string) $this->name);
        $firstName = '';

        foreach ((array) $this->data as $key => $value) {
            if (preg_match('/pr[eé]nom|first[\s_-]?name|given[\s_-]?name/iu', (string) $key)) {
                $firstName = trim(is_array($value) ? implode(' ', $value) : (string) $value);
                break;
            }
        }

        if ($firstName === '') {
            return $lastName;
        }
        if ($lastName === '' || stripos($lastName, $firstName) !== false) {
            return $lastName !== '' ? $lastName : $firstName;
        }

        return $firstName.' '.$lastName;
    }

    public function signature()
    {
        return $this->belongsTo(\App\Modules\Signing\Models\Signature::class);
    }

    public function signatures()
    {
        return $this->hasMany(\App\Modules\Documents\Models\DocumentSignature::class);
    }

    public function form()
    {
        return $this->belongsTo(\App\Modules\Forms\Models\Form::class);
    }

    public function agency()
    {
        return $this->belongsTo(\App\Modules\Catalog\Models\Agency::class);
    }

    /** Offers (company + product) the candidate picked on the agency link. */
    public function offers()
    {
        return $this->belongsToMany(\App\Modules\Catalog\Models\Offer::class)
            ->using(\App\Modules\Catalog\Models\CandidateOffer::class)
            // The candidate's answers to the offer's own section.
            ->withPivot('data')
            // An offer removed from the agency matrix still defines this candidate's contracts.
            ->withTrashed();
    }

    /**
     * Storage paths of every file this candidate uploaded: answers of the
     * questionnaire sections, answers to offer sections, and the CV.
     *
     * @return array<int, string>
     */
    public function uploadedFilePaths(): array
    {
        $paths = array_column($this->uploadedFiles(), 'path');
        if ($this->cv_url) {
            $paths[] = $this->cv_url;
        }

        return array_values(array_unique($paths));
    }

    /**
     * Files uploaded through the questionnaire and the offer sections, with
     * the field they answer.
     *
     * @return array<int, array{key: string, path: string, name: ?string, label: ?string}>
     */
    public function uploadedFiles(): array
    {
        $files = [];
        $collect = function ($value, string $key) use (&$collect, &$files) {
            if (! is_array($value)) {
                return;
            }
            if (isset($value['path']) && is_string($value['path'])) {
                $files[$value['path']] ??= [
                    'key' => $key,
                    'path' => $value['path'],
                    'name' => $value['name'] ?? null,
                    'label' => $value['label'] ?? null,
                ];

                return;
            }
            foreach ($value as $childKey => $item) {
                $collect($item, is_string($childKey) ? $childKey : $key);
            }
        };

        $collect($this->data, 'document');
        foreach ($this->offers as $offer) {
            $data = $offer->pivot->data;
            $collect(is_string($data) ? json_decode($data, true) : $data, 'document');
        }

        return array_values($files);
    }

    /**
     * Create a candidate from submitted data. Agency link flow keys:
     * "offer_ids" (picked offers) and "offer_data" (answers per offer id).
     */
    public static function createWithOffers(array $data): self
    {
        $offerIds = \Illuminate\Support\Arr::pull($data, 'offer_ids', []);
        $offerData = \Illuminate\Support\Arr::pull($data, 'offer_data', []);

        $candidate = static::create($data);

        if (! empty($offerIds)) {
            $candidate->offers()->sync(collect($offerIds)->mapWithKeys(fn ($id) => [
                $id => ['data' => $offerData[$id] ?? []],
            ])->all());
        }

        return $candidate;
    }

    /**
     * Contract templates this candidate must sign: for each company of the
     * picked offers, its templates matching the candidate's status (AUTO/VDI;
     * a template without status serves both). Candidates created before the
     * offer catalog get the contracts of the form they submitted.
     *
     * @return \Illuminate\Support\Collection<int, \App\Modules\Forms\Models\FormContract>
     */
    public function contractDefinitions(): \Illuminate\Support\Collection
    {
        $this->loadMissing('offers.company.contracts');

        if ($this->offers->isNotEmpty()) {
            return $this->offers
                ->pluck('company')
                ->filter()
                ->unique('id')
                ->sortBy('name')
                ->flatMap(fn ($company) => $company->contracts->filter(
                    fn ($contract) => ! $contract->work_status
                        || ! $this->work_status
                        || $contract->work_status === $this->work_status
                ))
                ->values();
        }

        $this->loadMissing('form.contracts');

        return collect($this->form?->contracts ?? []);
    }

    /**
     * Form answers a contract is filled from: the shared answers (base and
     * status sections) plus the answers to the offer sections of the
     * contract's company only.
     */
    public function dataForContract(?\App\Modules\Forms\Models\FormContract $contract): array
    {
        $data = $this->data ?? [];

        if (! $contract?->company_id) {
            return $data;
        }

        $this->loadMissing('offers');

        foreach ($this->offers->where('company_id', $contract->company_id) as $offer) {
            $data = array_merge($data, $offer->pivot->data ?? []);
        }

        return $data;
    }

    /**
     * Candidates a recruiter holding one of $roleIds may see: through the
     * agency's role, or the legacy form's role.
     */
    public function scopeVisibleToRoles($query, $roleIds)
    {
        return $query->where(function ($q) use ($roleIds) {
            $q->whereHas('agency', fn ($a) => $a->whereIn('role_id', $roleIds))
                ->orWhereHas('form', fn ($f) => $f->whereIn('role_id', $roleIds));
        });
    }

    public function isVisibleToRoles($roleIds): bool
    {
        $roleIds = collect($roleIds);

        return ($this->agency?->role_id && $roleIds->contains($this->agency->role_id))
            || ($this->form?->role_id && $roleIds->contains($this->form->role_id));
    }

    public function assignedTo()
    {
        return $this->belongsTo(\App\Models\User::class, 'assigned_to');
    }

    public function generatedContracts()
    {
        return $this->hasMany(\App\Modules\Forms\Models\GeneratedContract::class);
    }

    public function signedBy()
    {
        return $this->belongsTo(\App\Models\User::class, 'signed_by_user_id');
    }

    public function signingInProgressBy()
    {
        return $this->belongsTo(\App\Models\User::class, 'signing_in_progress_by');
    }
}
