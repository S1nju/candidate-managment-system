<?php

use App\Modules\Candidates\Models\Candidate;
use App\Modules\Forms\Services\ContractGenerationService;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('prints contract dates in the French DD-MM-YYYY format', function () {
    $candidate = Candidate::create([
        'name' => 'Jeanne Dupont',
        'email' => 'jeanne@example.com',
        'contract_status' => 'pending',
        'data' => [
            'dob' => '1987-07-16',
            'birth_city' => 'Nancy',
            'start' => '2027-01-04T00:00:00.000000Z',
            'not_a_date' => '2027-13-45',
            'verified_data' => ['date_of_birth' => '1987-07-16'],
        ],
    ]);

    $resolved = app(ContractGenerationService::class)->resolvePlaceholders($candidate, [
        ['placeholder' => 'dob', 'source' => 'form_field', 'field_name' => 'dob'],
        ['placeholder' => 'start', 'source' => 'form_field', 'field_name' => 'start'],
        ['placeholder' => 'not_a_date', 'source' => 'form_field', 'field_name' => 'not_a_date'],
        ['placeholder' => 'birth', 'source' => 'concat', 'field_names' => ['dob', 'birth_city'], 'separator' => ' à '],
        ['placeholder' => 'didit_dob', 'source' => 'didit_data', 'field_name' => 'date_of_birth'],
        ['placeholder' => 'today', 'source' => 'system', 'field_name' => 'date'],
    ]);

    expect($resolved['dob'])->toBe('16-07-1987')
        ->and($resolved['start'])->toBe('04-01-2027')
        ->and($resolved['not_a_date'])->toBe('2027-13-45')
        ->and($resolved['birth'])->toBe('16-07-1987 à Nancy')
        ->and($resolved['didit_dob'])->toBe('16-07-1987')
        ->and($resolved['today'])->toBe(now()->format('d-m-Y'));
});
