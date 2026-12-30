<?php

use App\Modules\Users\Http\Controllers\AdminUserController;
use App\Modules\Users\Http\Controllers\RoleController;
use App\Modules\Users\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum'])->group(function () {
    Route::put('/profile', [UserController::class, 'updateProfile']);
    Route::put('/change-password', [UserController::class, 'changePassword']);

    Route::prefix('admin')->group(function () {
        // Role list is needed both to assign roles to users and to edit roles.
        Route::get('/roles', [RoleController::class, 'index'])->middleware('permission:users.manage|roles.manage|agencies.manage');
        Route::get('/permissions', [AdminUserController::class, 'getPermissions'])->middleware('permission:users.manage|roles.manage');

        Route::middleware('permission:users.manage')->group(function () {
            Route::post('/users/{user}/roles', [UserController::class, 'updateRoles']);
            Route::post('/users/{user}/reset-password', [AdminUserController::class, 'resetPassword']);
            Route::post('/users/{id}/restore', [AdminUserController::class, 'restore']);
            Route::apiResource('users', AdminUserController::class);
        });

        Route::apiResource('roles', RoleController::class)->except(['index'])->middleware('permission:roles.manage');
    });
});
