<?php

use App\Modules\Candidates\Http\Controllers\CandidateController;
use App\Modules\Candidates\Http\Controllers\ContractController;
use App\Modules\Candidates\Http\Controllers\ContractLockController;
use App\Modules\Candidates\Http\Controllers\IdentityVerificationController;
use Illuminate\Support\Facades\Route;

Route::get('/candidates/verify-callback', [IdentityVerificationController::class, 'callback'])->middleware('throttle:60,1');
Route::get('/candidates/didit-decision/{sessionId}', [IdentityVerificationController::class, 'getDiditDecision'])
    ->middleware(['auth:sanctum', 'permission:candidates.view|candidates.view_all']);

Route::middleware('auth:sanctum')->group(function () {
    // Which candidates are visible (own agencies vs all) is decided in the controller.
    Route::middleware('permission:candidates.view|candidates.view_all')->group(function () {
        Route::get('/candidates', [CandidateController::class, 'index']);
        Route::get('/candidates/{candidate}', [CandidateController::class, 'show'])->whereNumber('candidate');
        Route::get('/candidates/{candidate}/files', [CandidateController::class, 'downloadFile'])->whereNumber('candidate');
        Route::get('/candidates/{candidate}/files/archive', [CandidateController::class, 'downloadAllFiles'])->whereNumber('candidate');
        Route::get('/candidates/{candidate}/preview-contract', [ContractController::class, 'preview']);
        Route::get('/candidates/{candidate}/signing-status', [ContractLockController::class, 'checkStatus']);
        Route::get('/contracts/{id}', [ContractController::class, 'download'])->where('id', '.*');
    });

    Route::middleware('permission:candidates.edit')->group(function () {
        Route::put('/candidates/{candidate}', [CandidateController::class, 'update']);
        Route::post('/candidates/{candidate}/assign', [CandidateController::class, 'assign']);
        Route::post('/candidates/{candidate}/generate-contract', [ContractController::class, 'generate']);
        Route::post('/candidates/{candidate}/regenerate-contracts', [ContractController::class, 'regenerate']);
    });

    Route::middleware('permission:candidates.invite')->group(function () {
        Route::post('/candidates/email-contracts', [CandidateController::class, 'createEmailContractInvite']);
        Route::post('/candidates/mailto', [CandidateController::class, 'generateMailtoLink']);
        Route::post('/candidates/{candidate}/send-signature-request', [ContractController::class, 'sendSignatureRequest']);
    });

    Route::middleware('permission:candidates.sign')->group(function () {
        Route::post('/candidates/{candidate}/acquire-lock', [ContractLockController::class, 'acquire']);
        Route::post('/candidates/{candidate}/release-lock', [ContractLockController::class, 'release']);
        Route::post('/candidates/{candidate}/ping', [ContractLockController::class, 'ping']);
        Route::post('/candidates/{candidate}/sign-contract', [ContractController::class, 'sign'])->middleware('throttle:60,1');
        Route::post('/candidates/{candidate}/reject-contract', [ContractController::class, 'reject'])->middleware('throttle:60,1');
    });

    Route::delete('/candidates/{candidate}', [CandidateController::class, 'destroy'])->middleware('permission:candidates.delete');
});

// Public Candidate Routes
Route::prefix('public/candidate')->group(function () {
    Route::get('/{token}', [\App\Modules\Candidates\Http\Controllers\PublicCandidateController::class, 'show']);
    Route::get('/{token}/preview', [\App\Modules\Candidates\Http\Controllers\PublicCandidateController::class, 'preview']);
    Route::post('/{token}/sign', [\App\Modules\Candidates\Http\Controllers\PublicCandidateController::class, 'sign']);
});
