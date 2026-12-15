<?php

namespace App\Modules\Forms\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Unsaved layout sent by the contract layout editor to render a preview PDF.
 */
class ContractPreviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'placeholders' => 'present|array',
            'placeholders.*.placeholder' => 'required|string|max:255',
            'placeholders.*.source' => 'nullable|string|max:50',
            'placeholders.*.field_type' => 'nullable|string|max:20',
            'placeholders.*.value' => 'nullable|string',
            'placeholders.*.position' => 'nullable|array',
            'placeholders.*.position.x' => 'required_with:placeholders.*.position|numeric|between:0,100',
            'placeholders.*.position.y' => 'required_with:placeholders.*.position|numeric|between:0,100',
            'placeholders.*.position.width' => 'nullable|numeric|between:0,100',
            'placeholders.*.position.height' => 'nullable|numeric|between:0,100',
            'placeholders.*.position.page' => 'required_with:placeholders.*.position|integer|min:1',
            'samples' => 'present|array',
            'samples.*' => 'nullable|string|max:255',
        ];
    }
}
