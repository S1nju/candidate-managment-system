<?php

use App\Modules\Catalog\Services\FormSectionService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The agency questionnaire is assembled from sections, each one a Form edited
 * with the regular form builder:
 *  - base: personal details, shared by every candidate;
 *  - auto / vdi: the candidate picks one status, which also selects the
 *    company contract templates (form_contracts.work_status);
 *  - offer: questions specific to a company × product pair (company_products),
 *    the same in every agency. Answers live on candidate_offer.data.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('forms', function (Blueprint $table) {
            // null = standalone (legacy) form; base | auto | vdi | offer = section.
            $table->string('kind')->nullable()->after('status')->index();
        });

        // Sections belong to the catalog, not to the admin who first edited
        // them: deleting that user must not cascade-delete the questionnaire.
        Schema::table('forms', function (Blueprint $table) {
            $table->dropForeign(['created_by']);
        });
        Schema::table('forms', function (Blueprint $table) {
            $table->foreignId('created_by')->nullable()->change();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
        });

        Schema::create('company_products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('form_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();

            $table->unique(['company_id', 'product_id']);
        });

        Schema::table('candidates', function (Blueprint $table) {
            $table->string('work_status')->nullable()->after('agency_id');
        });

        Schema::table('candidate_offer', function (Blueprint $table) {
            $table->json('data')->nullable();
        });

        Schema::table('form_contracts', function (Blueprint $table) {
            // null = used for both statuses.
            $table->string('work_status')->nullable()->after('company_id');
        });

        app(FormSectionService::class)->ensureCoreSections();
    }

    public function down(): void
    {
        DB::table('forms')->whereIn('kind', FormSectionService::KINDS)->delete();

        Schema::table('form_contracts', fn (Blueprint $table) => $table->dropColumn('work_status'));
        Schema::table('candidate_offer', fn (Blueprint $table) => $table->dropColumn('data'));
        Schema::table('candidates', fn (Blueprint $table) => $table->dropColumn('work_status'));
        Schema::dropIfExists('company_products');
        Schema::table('forms', function (Blueprint $table) {
            $table->dropIndex(['kind']);
            $table->dropColumn('kind');
        });
    }
};
