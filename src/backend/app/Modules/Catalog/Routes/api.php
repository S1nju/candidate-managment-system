<?php

use App\Modules\Catalog\Http\Controllers\AgencyController;
use App\Modules\Catalog\Http\Controllers\CompanyContractController;
use App\Modules\Catalog\Http\Controllers\CompanyController;
use App\Modules\Catalog\Http\Controllers\FormSectionController;
use App\Modules\Catalog\Http\Controllers\ProductController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    // Read-only lists, used by recruiters to filter candidates.
    Route::get('agencies', [AgencyController::class, 'index']);
    Route::get('companies', [CompanyController::class, 'index']);
    Route::get('products', [ProductController::class, 'index']);

    Route::middleware('role:admin')->group(function () {
        Route::apiResource('companies', CompanyController::class)->except(['index']);
        Route::apiResource('products', ProductController::class)->except(['index', 'show']);
        Route::apiResource('agencies', AgencyController::class)->except(['index']);
        Route::put('agencies/{agency}/offers', [AgencyController::class, 'syncOffers']);

        Route::get('companies/{company}/contracts/{id}/template', [CompanyContractController::class, 'downloadTemplate']);
        Route::post('companies/{company}/contracts/{id}/preview', [CompanyContractController::class, 'preview']);
        Route::get('companies/{company}/contracts', [CompanyContractController::class, 'index']);
        Route::post('companies/{company}/contracts', [CompanyContractController::class, 'store']);
        Route::get('companies/{company}/contracts/{id}', [CompanyContractController::class, 'show']);
        Route::match(['put', 'patch'], 'companies/{company}/contracts/{id}', [CompanyContractController::class, 'update']);
        Route::delete('companies/{company}/contracts/{id}', [CompanyContractController::class, 'destroy']);

        Route::get('form-sections', [FormSectionController::class, 'index']);
        Route::get('companies/{company}/product-sections', [FormSectionController::class, 'productSections']);
        Route::post('companies/{company}/products/{product}/section', [FormSectionController::class, 'ensureProductSection']);
    });
});
