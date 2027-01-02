<?php

use App\Modules\Catalog\Http\Controllers\AgencyController;
use App\Modules\Catalog\Http\Controllers\CompanyContractController;
use App\Modules\Catalog\Http\Controllers\CompanyController;
use App\Modules\Catalog\Http\Controllers\FormSectionController;
use App\Modules\Catalog\Http\Controllers\ProductController;
use Illuminate\Support\Facades\Route;

// Anyone who can manage one catalog section may also read the others.
$catalogRead = 'permission:catalog.view|agencies.manage|companies.manage|products.manage|questionnaire.manage';

Route::middleware('auth:sanctum')->group(function () use ($catalogRead) {
    // Read-only lists, used by recruiters to filter candidates.
    Route::get('agencies', [AgencyController::class, 'index']);
    Route::get('companies', [CompanyController::class, 'index']);
    Route::get('products', [ProductController::class, 'index']);

    Route::middleware($catalogRead)->group(function () {
        Route::get('agencies/{agency}', [AgencyController::class, 'show']);
        Route::get('agencies/{agency}/poster', [AgencyController::class, 'poster']);
        Route::get('companies/{company}', [CompanyController::class, 'show']);
        Route::get('companies/{company}/contracts', [CompanyContractController::class, 'index']);
        Route::get('companies/{company}/contracts/{id}', [CompanyContractController::class, 'show']);
        Route::get('companies/{company}/contracts/{id}/template', [CompanyContractController::class, 'downloadTemplate']);
        Route::post('companies/{company}/contracts/{id}/preview', [CompanyContractController::class, 'preview']);
        Route::get('form-sections', [FormSectionController::class, 'index']);
        Route::get('companies/{company}/product-sections', [FormSectionController::class, 'productSections']);
    });

    Route::middleware('permission:agencies.manage')->group(function () {
        Route::apiResource('agencies', AgencyController::class)->except(['index', 'show']);
        Route::put('agencies/{agency}/offers', [AgencyController::class, 'syncOffers']);
    });

    Route::middleware('permission:companies.manage')->group(function () {
        Route::apiResource('companies', CompanyController::class)->except(['index', 'show']);
        Route::post('companies/{company}/contracts', [CompanyContractController::class, 'store']);
        Route::match(['put', 'patch'], 'companies/{company}/contracts/{id}', [CompanyContractController::class, 'update']);
        Route::delete('companies/{company}/contracts/{id}', [CompanyContractController::class, 'destroy']);
    });

    Route::apiResource('products', ProductController::class)->except(['index', 'show'])->middleware('permission:products.manage');

    // Creates the product's question section on first open, before editing it.
    Route::post('companies/{company}/products/{product}/section', [FormSectionController::class, 'ensureProductSection'])
        ->middleware('permission:questionnaire.manage|companies.manage|products.manage');
});
