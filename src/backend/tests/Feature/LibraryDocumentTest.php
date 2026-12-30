<?php

use App\Models\User;
use App\Modules\Forms\Models\LibraryDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('secure');
    Storage::disk('secure')->put('library_documents/annexe.pdf', '%PDF-1.4 test');

    $this->document = LibraryDocument::create([
        'name' => 'Annexe A',
        'description' => 'Ancienne description',
        'file_path' => 'library_documents/annexe.pdf',
        'original_filename' => 'annexe.pdf',
        'size' => 13,
        'elements' => [['id' => 'e1', 'type' => 'signature', 'page' => 1, 'x' => 50, 'y' => 50]],
    ]);

    Sanctum::actingAs(User::factory()->create()->givePermissionTo('library.manage'));
});

test('renaming a library document keeps its file and elements', function () {
    $this->post("/api/library-documents/{$this->document->id}", [
        '_method' => 'PUT',
        'name' => 'Annexe A - Clause de non-concurrence',
        'description' => '',
    ])->assertOk()->assertJsonPath('name', 'Annexe A - Clause de non-concurrence');

    $fresh = $this->document->fresh();
    expect($fresh->name)->toBe('Annexe A - Clause de non-concurrence')
        ->and($fresh->description)->toBeNull()
        ->and($fresh->file_path)->toBe('library_documents/annexe.pdf')
        ->and($fresh->elements)->toHaveCount(1);
    Storage::disk('secure')->assertExists('library_documents/annexe.pdf');
});

test('renaming rejects an empty name', function () {
    $this->putJson("/api/library-documents/{$this->document->id}", ['name' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('name');
});

test('admin initials can be placed on a library document', function () {
    $this->putJson("/api/library-documents/{$this->document->id}/elements", [
        'elements' => [
            ['id' => 'a1', 'type' => 'admin_initials', 'page' => 1, 'x' => 90, 'y' => 95, 'width' => 10, 'height' => 6],
        ],
    ])->assertOk();

    expect($this->document->fresh()->elements[0]['type'])->toBe('admin_initials');
});
