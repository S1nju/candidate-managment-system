<?php

namespace App\Modules\Forms\Services;

use App\Modules\Candidates\Models\Candidate;
use App\Modules\Forms\Models\FormContract;
use App\Modules\Forms\Models\GeneratedContract;
use App\Modules\Forms\Models\LibraryDocument;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use setasign\Fpdi\TcpdfFpdi;

class ContractGenerationService
{
    /**
     * Generate all contracts for a candidate based on the form they submitted.
     */
    public function generateForCandidate(Candidate $candidate)
    {
        foreach ($candidate->contractDefinitions() as $contract) {
            try {
                $this->generateContract($candidate, $contract);
            } catch (\Exception $e) {
                Log::error("Failed to generate contract {$contract->id} for candidate {$candidate->id}: ".$e->getMessage());
            }
        }
    }

    /**
     * Generate a single contract using PDF overlay.
     */
    public function generateContract(Candidate $candidate, FormContract $formContract)
    {
        $content = $this->generateContent($candidate, $formContract);
        $fileName = 'generated_contracts/'.$candidate->id.'_'.$formContract->id.'_'.time().'.pdf';

        Storage::disk('secure')->put($fileName, $content);

        // Re-resolve data for snapshot (or return it from generateContent, but for now simple re-resolve is cheap)
        $data = $this->resolvePlaceholders($candidate, $formContract->placeholders, $formContract);

        GeneratedContract::create([
            'candidate_id' => $candidate->id,
            'form_contract_id' => $formContract->id,
            'file_path' => $fileName,
            'data_snapshot' => $data,
            'generated_at' => now(),
        ]);
    }

    /**
     * Force-regenerate every unsigned contract of the candidate from the current
     * form/contract configuration. Contracts with any signature are left untouched.
     * Superseded unsigned PDFs are removed so the history keeps a single entry.
     *
     * @return array{regenerated: int, skipped_signed: int}
     */
    public function regenerateForCandidate(Candidate $candidate): array
    {
        $regenerated = 0;
        $skipped = 0;

        foreach ($candidate->contractDefinitions() as $contract) {
            $existing = GeneratedContract::where('candidate_id', $candidate->id)
                ->where('form_contract_id', $contract->id)
                ->get();

            if ($existing->contains(fn (GeneratedContract $gc) => $gc->hasAnySignature())) {
                $skipped++;

                continue;
            }

            $this->generateContract($candidate, $contract);
            $regenerated++;

            foreach ($existing as $old) {
                if ($old->file_path) {
                    Storage::disk('secure')->delete($old->file_path);
                }
                $old->delete();
            }
        }

        return ['regenerated' => $regenerated, 'skipped_signed' => $skipped];
    }

    /**
     * If the Form or FormContract template was edited since $existing was generated,
     * and nobody has signed it yet, regenerate the PDF so the candidate sees the
     * up-to-date document instead of a stale cached one.
     */
    public function regenerateIfStale(Candidate $candidate, FormContract $formContract, GeneratedContract $existing): GeneratedContract
    {
        if ($existing->hasAnySignature() || ! $existing->isStale()) {
            return $existing;
        }

        Log::info("GenContract: Regenerating stale contract for candidate {$candidate->id}, form_contract {$formContract->id} (form/template updated since last generation).");

        $this->generateContract($candidate, $formContract);

        return GeneratedContract::where('candidate_id', $candidate->id)
            ->where('form_contract_id', $formContract->id)
            ->latest('generated_at')
            ->first() ?? $existing;
    }

    public function generateContent(Candidate $candidate, FormContract $formContract): string
    {
        try {
            $data = $this->resolvePlaceholders($candidate, $formContract->placeholders, $formContract);

            $pdf = $this->renderTemplate($formContract, $formContract->placeholders ?? [], $data);

            // Append conditional annexes from the document library, based on the
            // candidate's form data, after the main template's own pages.
            foreach ($this->resolveAnnexDocuments($candidate, $formContract) as $annexDocument) {
                $this->appendAnnexPages($pdf, $annexDocument);
            }

            return $pdf->Output('', 'S');
        } catch (\Exception $e) {
            Log::error('CRITICAL: Contract generation failed: '.$e->getMessage()."\n".$e->getTraceAsString());
            throw $e;
        }
    }

    /**
     * Render the contract template with a layout that may not be saved yet:
     * text placeholders show the given sample values (e.g. the field labels)
     * and signature / image zones are drawn as labelled boxes, exactly where
     * and how big they will be stamped on the real contract.
     *
     * @param  array<int, array<string, mixed>>  $placeholders
     * @param  array<string, string>  $samples  placeholder => sample text / zone label
     */
    public function generatePreview(FormContract $formContract, array $placeholders, array $samples): string
    {
        return $this->renderTemplate($formContract, $placeholders, $samples, true)->Output('', 'S');
    }

    /**
     * Import every page of the contract template and stamp the placed
     * placeholders on it.
     *
     * Anchors match the layout editor: text is drawn from its left edge,
     * vertically centered on (x, y); images are centered on (x, y), with the
     * box width and the image's own aspect ratio (as the signing services do).
     *
     * @param  array<int, array<string, mixed>>  $placeholders
     * @param  array<string, mixed>  $data
     */
    protected function renderTemplate(FormContract $formContract, array $placeholders, array $data, bool $preview = false): TcpdfFpdi
    {
        $templatePath = $formContract->template_path; // Relative path on secure disk

        if (! Storage::disk('secure')->exists($templatePath)) {
            throw new \Exception("Template file not found at: {$templatePath}");
        }

        $pdf = new TcpdfFpdi;
        $pdf->SetAutoPageBreak(false); // CRITICAL: Prevent auto page breaks when placing elements near bottom
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(false);

        $pageCount = $pdf->setSourceFile(Storage::disk('secure')->path($templatePath));

        $fontFamily = in_array($formContract->font_family, FormContract::FONT_FAMILIES, true)
            ? $formContract->font_family
            : FormContract::DEFAULT_FONT_FAMILY;
        $fontSize = $formContract->font_size ?: FormContract::DEFAULT_FONT_SIZE;

        for ($pageNo = 1; $pageNo <= $pageCount; $pageNo++) {
            $templateId = $pdf->importPage($pageNo);
            $size = $pdf->getTemplateSize($templateId);
            $pdf->AddPage($size['orientation'], [$size['width'], $size['height']]);
            $pdf->useTemplate($templateId, 0, 0, $size['width'], $size['height'], true);

            foreach ($placeholders as $mapping) {
                // Use loose comparison for page number (string vs int)
                if (! isset($mapping['position']) || $mapping['position']['page'] != $pageNo) {
                    continue;
                }

                $placeholder = $mapping['placeholder'];
                $value = $data[$placeholder] ?? '';

                $x = ($mapping['position']['x'] / 100) * $size['width'];
                $y = ($mapping['position']['y'] / 100) * $size['height'];
                $w = (($mapping['position']['width'] ?? 0) / 100) * $size['width'];
                $h = (($mapping['position']['height'] ?? 0) / 100) * $size['height'];
                $boxWidth = $w > 0 ? $w : 50;

                $isImage = ($mapping['field_type'] ?? null) === 'image'
                    || (is_string($value) && (str_starts_with($value, 'data:image') || preg_match('/\.(png|jpe?g)$/i', $value)));

                if ($isImage) {
                    if ($preview) {
                        $this->drawPreviewImage($pdf, $mapping, (string) $value, $x, $y, $boxWidth, $h > 0 ? $h : $boxWidth / 3);
                    } elseif (! empty($value)) {
                        $this->drawImage($pdf, (string) $value, $x, $y, $boxWidth);
                    }

                    continue;
                }

                if ($value || $value === '0') {
                    $text = (string) $value;
                    $lineHeight = 6;
                    $pdf->SetFont($fontFamily, 'B', $fontSize);
                    $pdf->SetTextColor(0, 0, 0);
                    $pdf->setCellPaddings(0, 0, 0, 0);
                    $pdf->SetXY($x, $y - ($lineHeight / 2));
                    $pdf->Cell($pdf->GetStringWidth($text) + 1, $lineHeight, $text, 0, 0, 'L', false, '', 0, false, 'T', 'M');
                }
            }
        }

        return $pdf;
    }

    /** Stamp an image centered on (x, y), $width wide, keeping its aspect ratio. */
    protected function drawImage(TcpdfFpdi $pdf, string $value, float $x, float $y, float $width): void
    {
        $imageResult = $this->resolveImagePath($value);
        $foundPath = $imageResult['path'];

        try {
            if ($foundPath && file_exists($foundPath)) {
                $info = @getimagesize($foundPath);
                $height = ($info && $info[0] > 0) ? $width * $info[1] / $info[0] : $width / 3;
                $pdf->Image($foundPath, max(0, $x - $width / 2), max(0, $y - $height / 2), $width, 0);
            }
        } catch (\Exception $e) {
            Log::error('GenContract: Image embed error: '.$e->getMessage());
        } finally {
            if ($imageResult['is_temp'] && $foundPath && file_exists($foundPath)) {
                @unlink($foundPath);
            }
        }
    }

    /**
     * Preview of an image zone: company signatures are drawn for real (they
     * are static); every other zone becomes a dashed box with its label.
     */
    protected function drawPreviewImage(TcpdfFpdi $pdf, array $mapping, string $label, float $x, float $y, float $width, float $height): void
    {
        $staticValue = (string) ($mapping['value'] ?? '');
        // Only local images: the preview layout comes unsaved from the request.
        if (($mapping['source'] ?? null) === 'static_signature'
            && (str_starts_with($staticValue, 'data:image') || str_contains($staticValue, '/storage/'))) {
            $this->drawImage($pdf, $staticValue, $x, $y, $width);

            return;
        }

        $left = max(0, $x - $width / 2);
        $top = max(0, $y - $height / 2);

        $pdf->SetAlpha(0.15);
        $pdf->SetFillColor(37, 99, 235);
        $pdf->Rect($left, $top, $width, $height, 'F');
        $pdf->SetAlpha(1);
        $pdf->SetLineStyle(['width' => 0.3, 'dash' => '2,1.5', 'color' => [37, 99, 235]]);
        $pdf->Rect($left, $top, $width, $height, 'D');
        $pdf->SetLineStyle(['width' => 0.2, 'dash' => 0, 'color' => [0, 0, 0]]);

        $pdf->SetFont('helvetica', 'B', 8);
        $pdf->SetTextColor(30, 64, 175);
        $pdf->setCellPaddings(1, 0, 1, 0);
        $pdf->SetXY($left, $top);
        $pdf->Cell($width, $height, $label !== '' ? $label : $mapping['placeholder'], 0, 0, 'C', false, '', 1, false, 'T', 'M');
        $pdf->SetTextColor(0, 0, 0);
    }

    /**
     * Append every page of a library document to the end of the PDF being built,
     * as plain pages (no overlay).
     */
    protected function appendAnnexPages(TcpdfFpdi $pdf, LibraryDocument $document): void
    {
        if (! Storage::disk('secure')->exists($document->file_path)) {
            Log::error("GenContract: Annex document {$document->id} file missing at {$document->file_path}");

            return;
        }

        try {
            $annexPath = Storage::disk('secure')->path($document->file_path);
            $pageCount = $pdf->setSourceFile($annexPath);

            for ($pageNo = 1; $pageNo <= $pageCount; $pageNo++) {
                $templateId = $pdf->importPage($pageNo);
                $size = $pdf->getTemplateSize($templateId);
                $pdf->AddPage($size['orientation'], [$size['width'], $size['height']]);
                $pdf->useTemplate($templateId, 0, 0, $size['width'], $size['height'], true);

            }
        } catch (\Exception $e) {
            Log::error("GenContract: Failed to append annex document {$document->id}: ".$e->getMessage());
        }
    }

    /**
     * Determine which library documents should be merged onto this contract.
     *
     * Catalog flow: the pricing grids of the offers the candidate picked for
     * this contract's company, in the variant matching the candidate's
     * contract type (AUTO or VDI). Legacy flow: the contract's annex rules,
     * matched against the candidate's submitted form data.
     *
     * Rule shape: { field_name, operator: 'equals'|'not_equals'|'contains'|'in', value, document_ids: [] }
     *
     * @return \Illuminate\Support\Collection<int, LibraryDocument>
     */
    public function resolveAnnexDocuments(Candidate $candidate, FormContract $formContract)
    {
        $candidate->loadMissing('offers.product', 'offers.autoGrid', 'offers.vdiGrid');

        if ($candidate->offers->isNotEmpty()) {
            if (! $formContract->company_id) {
                return collect();
            }

            return $candidate->offers
                ->where('company_id', $formContract->company_id)
                ->sortBy(fn ($offer) => $offer->product?->name)
                ->map(fn ($offer) => $offer->gridFor($candidate->work_status))
                ->filter()
                ->unique('id')
                ->values();
        }

        $rules = $formContract->annex_rules ?? [];
        if (empty($rules)) {
            return collect();
        }

        $documentIds = [];
        foreach ($rules as $rule) {
            $fieldName = $rule['field_name'] ?? null;
            $operator = $rule['operator'] ?? 'equals';
            $expected = $rule['value'] ?? null;
            $ruleDocumentIds = $rule['document_ids'] ?? [];

            if (! $fieldName || empty($ruleDocumentIds)) {
                continue;
            }

            $actual = $candidate->data[$fieldName] ?? null;

            if ($this->ruleMatches($operator, $actual, $expected)) {
                array_push($documentIds, ...$ruleDocumentIds);
            }
        }

        if (empty($documentIds)) {
            return collect();
        }

        $documentIds = array_values(array_unique($documentIds));
        $documents = LibraryDocument::whereIn('id', $documentIds)->get()->keyBy('id');

        // Preserve the order documents were matched in.
        return collect($documentIds)->map(fn ($id) => $documents->get($id))->filter()->values();
    }

    protected function ruleMatches(string $operator, mixed $actual, mixed $expected): bool
    {
        // A field like a multi-select checkbox group stores an array of selected
        // values - match against each one individually rather than collapsing
        // the array to an empty string, otherwise rules never match.
        $actualValues = is_array($actual)
            ? array_map(fn ($v) => trim((string) $v), $actual)
            : [trim((string) $actual)];

        $expectedStr = is_array($expected) ? '' : trim((string) $expected);
        $expectedList = array_map('strtolower', array_map('trim', is_array($expected) ? $expected : explode(',', (string) $expected)));

        return match ($operator) {
            'not_equals' => ! collect($actualValues)->contains(fn ($v) => strcasecmp($v, $expectedStr) === 0),
            'contains' => collect($actualValues)->contains(fn ($v) => $v !== '' && stripos($v, $expectedStr) !== false),
            'in' => collect($actualValues)->contains(fn ($v) => in_array(strtolower($v), $expectedList, true)),
            default => collect($actualValues)->contains(fn ($v) => strcasecmp($v, $expectedStr) === 0), // 'equals'
        };
    }

    /**
     * Resolve image path from string (base64, storage URL, http link, or file path).
     */
    protected function resolveImagePath(string $value): array
    {
        // 1. Base64 Image
        if (str_starts_with($value, 'data:image')) {
            if (preg_match('/^data:image\/(\w+);base64,/', $value)) {
                $data = substr($value, strpos($value, ',') + 1);
                $decoded = base64_decode($data);
                if ($decoded !== false) {
                    $tempFile = tempnam(sys_get_temp_dir(), 'contract_img_b64');
                    file_put_contents($tempFile, $decoded);

                    return ['path' => $tempFile, 'is_temp' => true];
                }
            }
        }

        // 2. Storage URL / relative path
        if (str_contains($value, '/storage/')) {
            $parts = explode('/storage/', $value, 2);
            if (isset($parts[1])) {
                $candidatePath = storage_path('app/public/'.ltrim($parts[1], '/'));
                if (file_exists($candidatePath)) {
                    return ['path' => $candidatePath, 'is_temp' => false];
                }
            }
        }

        // 3. External HTTP(S) URL
        if (str_starts_with($value, 'http')) {
            try {
                $response = \Illuminate\Support\Facades\Http::timeout(5)->get($value);
                if ($response->successful()) {
                    $tempFile = tempnam(sys_get_temp_dir(), 'contract_img_http');
                    file_put_contents($tempFile, $response->body());

                    return ['path' => $tempFile, 'is_temp' => true];
                }
            } catch (\Exception $e) {
                Log::error('GenContract: Image download failed: '.$e->getMessage());
            }
        }

        // 4. Local File System Paths
        $possiblePaths = [
            storage_path('app/secure/'.$value),
            storage_path('app/'.$value),
            storage_path($value),
            public_path($value),
            $value,
        ];

        foreach ($possiblePaths as $testPath) {
            if (file_exists($testPath) && is_file($testPath)) {
                return ['path' => $testPath, 'is_temp' => false];
            }
        }

        return ['path' => null, 'is_temp' => false];
    }

    /**
     * Get resolved data for all contracts associated with a candidate's form.
     */
    public function getCandidateDataWithPlaceholders(Candidate $candidate): array
    {
        $result = [];
        foreach ($candidate->contractDefinitions() as $contract) {
            $result[] = [
                'contract_id' => $contract->id,
                'name' => $contract->company ? "{$contract->company->name} — {$contract->name}" : $contract->name,
                'template_path' => $contract->template_path,
                'data' => $this->resolvePlaceholders($candidate, $contract->placeholders, $contract),
                'placeholders' => array_merge(
                    $contract->placeholders ?? [],
                    $this->annexSignaturePlaceholders($candidate, $contract),
                ),
            ];
        }

        return $result;
    }

    /**
     * Signature / initials boxes and text fields placed on the library documents appended to this
     * contract, expressed as layout placeholders whose page numbers account for
     * the template's own pages and any annex appended before them.
     */
    public function annexSignaturePlaceholders(Candidate $candidate, FormContract $formContract): array
    {
        $annexes = $this->resolveAnnexDocuments($candidate, $formContract);
        if ($annexes->isEmpty()) {
            return [];
        }

        $offset = $this->countPdfPages($formContract->template_path);
        if ($offset === null) {
            return [];
        }

        $placeholders = [];
        foreach ($annexes as $annex) {
            foreach ($annex->elements ?? [] as $element) {
                $type = $element['type'] ?? null;
                if (in_array($type, ['signature', 'initials', 'admin_signature', 'admin_initials', 'text'], true)) {
                    // 'text' = free-text field the candidate fills in while signing (its text is the label)
                    $isText = $type === 'text';
                    $placeholders[] = [
                        'placeholder' => "{$type}_annex_{$annex->id}_".($element['id'] ?? uniqid()),
                        'source' => 'system',
                        'field_name' => $isText ? 'text_input' : $type,
                        'field_type' => $isText ? 'text' : 'image',
                        'label' => $isText ? ($element['text'] ?? null) : null,
                        'position' => [
                            'x' => (float) $element['x'],
                            'y' => (float) $element['y'],
                            'width' => (float) ($element['width'] ?? ($isText ? 30 : 20)),
                            'height' => (float) ($element['height'] ?? ($isText ? 4 : 10)),
                            'page' => $offset + (int) $element['page'],
                        ],
                    ];
                }
            }

            $annexPages = $this->countPdfPages($annex->file_path);
            if ($annexPages === null) {
                break; // Can't know where later annexes start - don't misplace their boxes.
            }
            $offset += $annexPages;
        }

        return $placeholders;
    }

    protected function countPdfPages(?string $securePath): ?int
    {
        if (! $securePath || ! Storage::disk('secure')->exists($securePath)) {
            return null;
        }

        try {
            return (new TcpdfFpdi)->setSourceFile(Storage::disk('secure')->path($securePath));
        } catch (\Exception $e) {
            Log::error("GenContract: Could not count pages of {$securePath}: ".$e->getMessage());

            return null;
        }
    }

    /**
     * Look up a submitted form field value (falls back to case-insensitive keys and
     * to a direct candidate attribute such as name/email).
     */
    protected function resolveFormFieldValue(Candidate $candidate, string $fieldName, string $cleanKey, string $searchKey): mixed
    {
        $value = $candidate->data[$fieldName] ?? $candidate->data[$cleanKey] ?? $candidate->data[$searchKey] ?? '';

        // If we still don't have it, maybe try case-insensitive?
        if (empty($value) && ! empty($candidate->data)) {
            foreach ($candidate->data as $k => $v) {
                if (strtolower($k) === strtolower($fieldName) || strtolower($k) === strtolower($cleanKey)) {
                    $value = $v;
                    break;
                }
            }
        }

        // Fallback: Check if it exists as a direct attribute on the candidate model (e.g. name, email)
        if (empty($value)) {
            $value = $candidate->{$fieldName} ?? $candidate->{$cleanKey} ?? $candidate->{$searchKey} ?? '';
        }

        $value = $this->formatDate($value);

        // If it's a file object from dynamic form, we want the path for images
        if (is_array($value) && isset($value['path'])) {
            $value = $value['path'];
        } elseif (is_array($value) && isset($value['name']) && ! isset($value['path'])) {
            $value = $value['name'];
        }

        return $value;
    }

    /**
     * Contracts print dates the French way (DD-MM-YYYY). Form date inputs and
     * the identity check store ISO dates (YYYY-MM-DD, possibly with a time);
     * any other value is returned unchanged.
     */
    protected function formatDate(mixed $value): mixed
    {
        if ($value instanceof \DateTimeInterface) {
            return $value->format('d-m-Y');
        }

        if (is_string($value) && preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/', trim($value), $m)
            && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
            return "{$m[3]}-{$m[2]}-{$m[1]}";
        }

        return $value;
    }

    /**
     * Resolve placeholders to actual values.
     */
    public function resolvePlaceholders(Candidate $candidate, ?array $mappings, ?FormContract $contract = null): array
    {
        if (empty($mappings)) {
            return [];
        }

        if ($contract?->company_id) {
            // A company contract sees the answers to its own offer sections
            // only; work on a copy so the candidate model keeps its data.
            $scoped = clone $candidate;
            $scoped->data = $candidate->dataForContract($contract);
            $candidate = $scoped;
        }

        $resolved = [];
        foreach ($mappings as $mapping) {
            $value = '';
            $source = $mapping['source'] ?? '';
            $fieldName = $mapping['field_name'] ?? '';
            $placeholder = $mapping['placeholder'] ?? '';

            if (! $placeholder) {
                continue;
            }

            // Fallback to placeholder name if field_name is empty
            $searchKey = $fieldName ?: $placeholder;
            // Strip {} if present from placeholder for search
            $cleanKey = str_replace(['{{', '}}'], '', $searchKey);

            switch ($source) {
                case 'form_field':
                    $value = $this->resolveFormFieldValue($candidate, $fieldName, $cleanKey, $searchKey);
                    break;
                case 'concat':
                    // Several form fields joined with a separator (e.g. first name + last name).
                    $separator = (string) ($mapping['separator'] ?? ' ');
                    $parts = [];
                    foreach ((array) ($mapping['field_names'] ?? []) as $partName) {
                        $part = $this->resolveFormFieldValue($candidate, (string) $partName, (string) $partName, (string) $partName);
                        if (is_array($part)) {
                            $part = implode(', ', array_map('strval', $part));
                        }
                        $part = trim((string) $part);
                        if ($part !== '') {
                            $parts[] = $part;
                        }
                    }
                    $value = implode($separator, $parts);
                    break;
                case 'candidate_data':
                    $value = $this->formatDate($candidate->{$fieldName} ?? $candidate->{$searchKey} ?? '');
                    break;
                case 'didit_data':
                    // Fetch from verified data if available
                    $verifiedData = $candidate->data['verified_data'] ?? [];
                    $value = $this->formatDate($verifiedData[$fieldName] ?? $verifiedData[$cleanKey] ?? '[Not Verified]');
                    break;
                case 'static_signature':
                    // Value is the direct path/URL to the signature image
                    $value = $mapping['value'] ?? '';
                    break;
                case 'system':
                    if ($searchKey === 'date' || $cleanKey === 'date') {
                        $value = date('d-m-Y');
                    } else {
                        $value = '';
                    }
                    break;
            }

            \Illuminate\Support\Facades\Log::info("GenContract: Resolved '{$placeholder}' (key: {$searchKey}) to value type: ".gettype($value));
            $resolved[$placeholder] = $value;
        }

        return $resolved;
    }
}
