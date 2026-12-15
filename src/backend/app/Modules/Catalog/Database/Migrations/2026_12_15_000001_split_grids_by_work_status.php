<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A pricing grid now depends on the candidate's contract type: an AUTO
 * candidate and a VDI candidate picking the same offer get different grids.
 *
 * The single grid of each offer (and each product's default grid) is copied
 * into both the AUTO and VDI slots, so existing contracts render unchanged.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('offers', function (Blueprint $table) {
            $table->foreignId('auto_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
            $table->foreignId('vdi_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
        });

        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('default_auto_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
            $table->foreignId('default_vdi_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
        });

        DB::table('offers')->update([
            'auto_library_document_id' => DB::raw('library_document_id'),
            'vdi_library_document_id' => DB::raw('library_document_id'),
        ]);

        DB::table('products')->update([
            'default_auto_library_document_id' => DB::raw('default_library_document_id'),
            'default_vdi_library_document_id' => DB::raw('default_library_document_id'),
        ]);

        Schema::table('offers', fn (Blueprint $table) => $table->dropConstrainedForeignId('library_document_id'));
        Schema::table('products', fn (Blueprint $table) => $table->dropConstrainedForeignId('default_library_document_id'));
    }

    public function down(): void
    {
        Schema::table('offers', function (Blueprint $table) {
            $table->foreignId('library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
        });

        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('default_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
        });

        DB::table('offers')->update(['library_document_id' => DB::raw('COALESCE(auto_library_document_id, vdi_library_document_id)')]);
        DB::table('products')->update(['default_library_document_id' => DB::raw('COALESCE(default_auto_library_document_id, default_vdi_library_document_id)')]);

        Schema::table('offers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('auto_library_document_id');
            $table->dropConstrainedForeignId('vdi_library_document_id');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropConstrainedForeignId('default_auto_library_document_id');
            $table->dropConstrainedForeignId('default_vdi_library_document_id');
        });
    }
};
