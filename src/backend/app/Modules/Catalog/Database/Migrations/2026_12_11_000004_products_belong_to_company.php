<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A product now belongs to one company: "Free" sold for GOVAD and "Free"
 * sold for JUSTCOST are two products, each with its own default grid and
 * questions. Products already used by several companies are split, and the
 * offers / question sections of each company are moved onto its own copy.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('company_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $table->dropUnique('products_name_unique');
            $table->unique(['company_id', 'name']);
        });

        DB::transaction(function () {
            foreach (DB::table('products')->orderBy('id')->get() as $product) {
                $companyIds = DB::table('offers')->where('product_id', $product->id)->pluck('company_id')
                    ->merge(DB::table('company_products')->where('product_id', $product->id)->pluck('company_id'))
                    ->unique()
                    ->sort()
                    ->values();

                if ($companyIds->isEmpty()) {
                    // Never sold anywhere: the admin assigns it from the products page.
                    continue;
                }

                DB::table('products')->where('id', $product->id)->update(['company_id' => $companyIds->first()]);

                foreach ($companyIds->slice(1) as $companyId) {
                    $copyId = DB::table('products')->insertGetId([
                        'company_id' => $companyId,
                        'name' => $product->name,
                        'default_library_document_id' => $product->default_library_document_id,
                        'created_at' => $product->created_at,
                        'updated_at' => now(),
                        'deleted_at' => $product->deleted_at,
                    ]);

                    foreach (['offers', 'company_products'] as $table) {
                        DB::table($table)
                            ->where('product_id', $product->id)
                            ->where('company_id', $companyId)
                            ->update(['product_id' => $copyId]);
                    }
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['company_id', 'name']);
            $table->dropConstrainedForeignId('company_id');
        });
    }
};
