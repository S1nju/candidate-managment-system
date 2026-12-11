<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Offer catalog: companies (Winback, GoVad...), products (Free, Bouygues...),
 * agencies (one per city, each with its own public link) and offers - the
 * agency x company x product matrix, each offer carrying its pricing grid.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('color', 7)->default('#3b82f6');
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            // Grid pre-selected when this product is enabled in an agency.
            $table->foreignId('default_library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
            $table->timestamps();
            // Removing a cell from the matrix keeps candidates' past choices intact.
            $table->softDeletes();
        });

        Schema::create('agencies', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name')->unique();
            $table->string('status')->default('active');
            // Questionnaire the candidate fills in on this agency's public link.
            $table->foreignId('form_id')->nullable()->constrained('forms')->nullOnDelete();
            // Recruiters holding this role see the agency's candidates.
            $table->foreignId('role_id')->nullable()->constrained('roles')->nullOnDelete();
            $table->boolean('kyc_enabled')->default(false);
            $table->timestamps();
        });

        Schema::create('offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            // Pricing grid PDF appended to the company's contract.
            $table->foreignId('library_document_id')->nullable()->constrained('library_documents')->nullOnDelete();
            $table->timestamps();
            // Removing a cell from the matrix keeps candidates' past choices intact.
            $table->softDeletes();

            $table->unique(['agency_id', 'company_id', 'product_id']);
        });

        Schema::create('candidate_offer', function (Blueprint $table) {
            $table->foreignId('candidate_id')->constrained()->cascadeOnDelete();
            $table->foreignId('offer_id')->constrained()->cascadeOnDelete();
            $table->primary(['candidate_id', 'offer_id']);
        });

        Schema::table('candidates', function (Blueprint $table) {
            $table->foreignId('agency_id')->nullable()->after('form_id')->constrained()->nullOnDelete();
        });

        // A contract template now belongs to a company; form_id stays for the
        // legacy per-form flow (candidates created before the catalog).
        Schema::table('form_contracts', function (Blueprint $table) {
            $table->foreignId('company_id')->nullable()->after('form_id')->constrained()->cascadeOnDelete();
            $table->foreignId('form_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('form_contracts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('company_id');
        });

        Schema::table('candidates', function (Blueprint $table) {
            $table->dropConstrainedForeignId('agency_id');
        });

        Schema::dropIfExists('candidate_offer');
        Schema::dropIfExists('offers');
        Schema::dropIfExists('agencies');
        Schema::dropIfExists('products');
        Schema::dropIfExists('companies');
    }
};
