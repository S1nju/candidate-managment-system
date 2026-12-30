<?php

namespace App\Modules\Forms\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Candidates\Models\Candidate;
use App\Modules\Candidates\Services\DiditService;
use App\Modules\Catalog\Models\Agency;
use App\Modules\Catalog\Services\FormSectionService;
use App\Modules\Forms\Models\Form;
use App\Modules\Forms\Services\ContractGenerationService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Public apply links. Two kinds of uuid are accepted:
 *  - a standalone (legacy) form: its own fields, its own contracts;
 *  - an agency: base section → AUTO or VDI section → picked offers, each
 *    with its own section; one contract set per company.
 */
class PublicFormController extends Controller
{
    /** Default size limit of an uploaded document (10 MB). */
    private const MAX_UPLOAD_KB = 10240;

    public function __construct(
        protected DiditService $diditService,
        protected FormSectionService $sections,
    ) {}

    public function show(Request $request, string $uuid)
    {
        // Admins can preview non-active (draft/disabled) forms with ?preview=1.
        // The route is public, so resolve the Sanctum user explicitly.
        $isPreview = $request->boolean('preview') && $request->user('sanctum')?->can('questionnaire.manage');

        $form = $this->findStandaloneForm($uuid, ! $isPreview);

        if ($form) {
            return response()->json($form);
        }

        return response()->json($this->sections->publicPayload($this->findAgency($uuid, $isPreview)));
    }

    public function submit(Request $request, string $uuid, ContractGenerationService $contractService)
    {
        $form = $this->findStandaloneForm($uuid, true);
        $agency = $form ? null : $this->findAgency($uuid, false);

        $rules = ['fields.email' => 'required|email|max:255'];
        $messages = [];
        $offerFields = collect();

        if ($form) {
            $sharedFields = $form->fields;
            $rules['fields.name'] = 'required|string|max:255';
        } else {
            $workStatus = $request->input('work_status');
            $rules['work_status'] = ['required', Rule::in(FormSectionService::STATUSES)];
            $rules['offer_ids'] = 'required|array|min:1';
            $rules['offer_ids.*'] = [
                'integer',
                Rule::exists('offers', 'id')->where('agency_id', $agency->id)->whereNull('deleted_at'),
            ];

            $sharedFields = $this->sections->section('base')->fields;
            if (in_array($workStatus, FormSectionService::STATUSES, true)) {
                $sharedFields = $sharedFields->concat($this->sections->section($workStatus)->fields);
            }

            $offerIds = array_values(array_unique(array_map('intval', (array) $request->input('offer_ids', []))));
            $offerFields = $this->sections->offerFields($agency, $offerIds);
        }

        $this->addFieldRules($sharedFields, 'fields', $request->input('fields', []), $rules, $messages, ['name', 'email']);
        foreach ($offerFields as $offerId => $fields) {
            $this->addFieldRules($fields, "offer_fields.{$offerId}", $request->input("offer_fields.{$offerId}", []), $rules, $messages);
        }

        $validator = Validator::make($request->all(), $rules, $messages);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Legacy forms keep every submitted key; agency links keep only the
        // fields of the sections the candidate actually went through.
        $fieldsData = $this->collectAnswers($request, $sharedFields, 'fields', keepUnknown: (bool) $form);

        $candidateData = [
            'form_id' => $form?->id ?? $this->sections->section('base')->id,
            'name' => $fieldsData['name']
                ?? $fieldsData['full_name']
                ?? (trim(($fieldsData['first_name'] ?? '').' '.($fieldsData['last_name'] ?? '')) ?: 'Unknown'),
            'email' => $fieldsData['email'],
            'phone' => $fieldsData['phone'] ?? null,
            'position' => $fieldsData['position'] ?? null,
            'gender' => $fieldsData['gender'] ?? null,
            'nationality' => $fieldsData['nationality'] ?? null,
            'dob' => $fieldsData['dob'] ?? null,
            'address' => $fieldsData['address'] ?? null,
            'social_security_number' => $fieldsData['social_security_number'] ?? $fieldsData['ssn'] ?? null,
            'emergency_phone' => $fieldsData['emergency_phone'] ?? null,
            'recruitment_city' => $fieldsData['recruitment_city'] ?? null,
            'animator_name' => $fieldsData['animator_name'] ?? null,
            'product_justcost' => $fieldsData['product_justcost'] ?? null,
            'contract_type' => $fieldsData['contract_type'] ?? null,
            'start_date' => $fieldsData['start_date'] ?? null,
            'contract_status' => 'pending',
            'data' => $fieldsData, // Store all form data as JSON
        ];

        if ($agency) {
            $candidateData['agency_id'] = $agency->id;
            $candidateData['work_status'] = $request->input('work_status');
            $candidateData['recruitment_city'] ??= $agency->name;
            $candidateData['offer_ids'] = $offerFields->keys()->all();
            $candidateData['offer_data'] = $offerFields
                ->map(fn ($fields, $offerId) => $this->collectAnswers($request, $fields, "offer_fields.{$offerId}"))
                ->all();
        }

        // If KYC is enabled, return redirect URL
        if ($agency ? $agency->kyc_enabled : $form->kyc_enabled) {
            try {
                $session = $this->diditService->createSession($candidateData);

                return response()->json([
                    'message' => 'Identity verification required',
                    'kyc_required' => true,
                    'kyc_redirect_url' => $session['url'],
                ], 201);
            } catch (\Exception $e) {
                return response()->json([
                    'message' => 'Failed to initiate KYC.',
                    'error' => $e->getMessage(),
                ], 500);
            }
        }

        // Create candidate immediately if KYC is disabled
        $candidate = Candidate::createWithOffers($candidateData);

        // Generate contracts automatically
        $contractService->generateForCandidate($candidate);

        return response()->json([
            'message' => 'Form submitted successfully',
            'candidate_id' => $candidate->id,
        ], 201);
    }

    /** A standalone form (not a questionnaire section) by uuid. */
    protected function findStandaloneForm(string $uuid, bool $activeOnly): ?Form
    {
        return Form::with('fields')
            ->where('uuid', $uuid)
            ->whereNull('kind')
            ->when($activeOnly, fn ($query) => $query->where('status', 'active'))
            ->first();
    }

    protected function findAgency(string $uuid, bool $isPreview): Agency
    {
        return Agency::where('uuid', $uuid)
            ->when(! $isPreview, fn ($query) => $query->where('status', 'active'))
            ->firstOrFail();
    }

    /**
     * Validation rules for $fields submitted under "$prefix.<name>".
     *
     * @param  array<int, string>  $skip  names whose rules the caller sets
     */
    protected function addFieldRules(Collection $fields, string $prefix, mixed $raw, array &$rules, array &$messages, array $skip = []): void
    {
        $raw = is_array($raw) ? $raw : [];

        foreach ($fields as $field) {
            if (in_array($field->name, $skip, true)) {
                continue;
            }

            $key = $prefix.'.'.$field->name;

            // A field hidden by its logic conditions must not be required
            // server-side, otherwise the candidate can never submit.
            if (! $this->conditionsMet($field, $raw)) {
                $rules[$key] = 'nullable';

                continue;
            }

            $validation = $field->validation_rules ?? [];
            $fieldRules = [! empty($validation['required']) ? 'required' : 'nullable'];

            $isFile = in_array($field->type, ['file', 'image']);

            if (isset($validation['max'])) {
                $fieldRules[] = 'max:'.$validation['max'];
            } elseif ($isFile) {
                $fieldRules[] = 'max:'.self::MAX_UPLOAD_KB;
            }
            if ($isFile && ($extensions = $this->acceptedExtensions($field))) {
                $fieldRules[] = 'mimes:'.implode(',', $extensions);
            }
            if (isset($validation['min'])) {
                $fieldRules[] = 'min:'.$validation['min'];
            }
            if (! empty($validation['pattern']) && in_array($field->type, ['text', 'number', 'textarea'])) {
                $fieldRules[] = 'regex:/'.str_replace('/', '\/', $validation['pattern']).'/';

                if (! empty($validation['pattern_message'])) {
                    $messages[$key.'.regex'] = $validation['pattern_message'];
                }
            }

            $fieldRules = array_merge($fieldRules, match (true) {
                $field->type === 'email' => ['email', 'string'],
                $field->type === 'number' => ['numeric'],
                in_array($field->type, ['file', 'image']) => ['file'],
                $field->type === 'checkbox_group' => ['array'],
                in_array($field->type, ['text', 'textarea']) => ['string'],
                default => [],
            });

            $rules[$key] = $fieldRules;
        }
    }

    /**
     * File extensions allowed by a field's "accept" rule (".pdf,.jpg", "image/*"),
     * or the image extensions for image fields. Empty = any file.
     *
     * @return array<int, string>
     */
    protected function acceptedExtensions($field): array
    {
        $images = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
        $accept = $field->validation_rules['accept'] ?? null;

        if (! $accept) {
            return $field->type === 'image' ? $images : [];
        }

        return collect(explode(',', strtolower($accept)))
            ->map(fn ($token) => trim($token))
            ->flatMap(fn ($token) => match (true) {
                $token === 'image/*' => $images,
                $token === 'application/pdf' => ['pdf'],
                str_starts_with($token, '.') => [substr($token, 1)],
                default => [],
            })
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    protected function conditionsMet($field, array $raw): bool
    {
        foreach ($field->conditions ?? [] as $cond) {
            if (empty($cond['field']) || empty($cond['operator'])) {
                continue;
            }

            $depValue = trim((string) ($raw[$cond['field']] ?? ''));
            $expected = trim((string) ($cond['value'] ?? ''));

            if ($cond['operator'] === 'equals' && $depValue !== $expected) {
                return false;
            }
            if ($cond['operator'] === 'not_equals' && $depValue === $expected) {
                return false;
            }
        }

        return true;
    }

    /** Answers to $fields submitted under $prefix, uploads stored on the secure disk. */
    protected function collectAnswers(Request $request, Collection $fields, string $prefix, bool $keepUnknown = false): array
    {
        $raw = (array) $request->input($prefix, []);
        $answers = $keepUnknown ? $raw : array_intersect_key($raw, $fields->pluck('name')->flip()->all());

        foreach ($fields as $field) {
            $key = $prefix.'.'.$field->name;

            if (in_array($field->type, ['file', 'image']) && $request->hasFile($key)) {
                $file = $request->file($key);
                $answers[$field->name] = [
                    'path' => $file->store('form_uploads', 'secure'),
                    'name' => $file->getClientOriginalName(),
                    'type' => $file->getClientMimeType(),
                    'label' => $field->label,
                ];
            }
        }

        return $answers;
    }
}
