<?php

use App\Modules\Catalog\Services\FormSectionService;
use App\Modules\Forms\Models\Form;
use Illuminate\Database\Migrations\Migration;

/**
 * Supporting documents (ID, photo, RIB, then VDI- or AUTO-specific ones)
 * appended to the existing auto / vdi questionnaire sections. Fields an
 * admin already added under the same name are left untouched.
 */
return new class extends Migration
{
    public function up(): void
    {
        $sections = app(FormSectionService::class);

        foreach (FormSectionService::STATUSES as $kind) {
            $form = $sections->section($kind);
            $existing = $form->fields->pluck('name')->all();
            $page = $form->fields->max('page') ?? 1;
            $order = ($form->fields->max('order') ?? -1) + 1;

            foreach ($sections->documentFields($kind) as $field) {
                if (in_array($field['name'], $existing, true)) {
                    continue;
                }

                $form->fields()->create([
                    'page' => $page,
                    'type' => $field['type'],
                    'label' => $field['label'],
                    'name' => $field['name'],
                    'validation_rules' => $field['rules'],
                    'order' => $order++,
                ]);
            }
        }
    }

    public function down(): void
    {
        $sections = app(FormSectionService::class);

        foreach (FormSectionService::STATUSES as $kind) {
            $names = array_column($sections->documentFields($kind), 'name');
            Form::where('kind', $kind)->first()?->fields()->whereIn('name', $names)->delete();
        }
    }
};
