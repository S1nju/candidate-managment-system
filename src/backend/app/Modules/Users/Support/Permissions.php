<?php

namespace App\Modules\Users\Support;

/**
 * Catalogue of the permissions a role can be granted.
 *
 * The admin role always holds every permission (see the Gate::before in
 * AppServiceProvider); other roles only get what is ticked on the Roles page.
 * Labels live in the frontend translations, keyed by permission name.
 */
final class Permissions
{
    public const CANDIDATES_VIEW = 'candidates.view';

    public const CANDIDATES_VIEW_ALL = 'candidates.view_all';

    public const CANDIDATES_EDIT = 'candidates.edit';

    public const CANDIDATES_INVITE = 'candidates.invite';

    public const CANDIDATES_SIGN = 'candidates.sign';

    public const CANDIDATES_DELETE = 'candidates.delete';

    public const EMAIL_CONTRACTS_MANAGE = 'email_contracts.manage';

    public const LIBRARY_MANAGE = 'library.manage';

    public const CATALOG_VIEW = 'catalog.view';

    public const AGENCIES_MANAGE = 'agencies.manage';

    public const COMPANIES_MANAGE = 'companies.manage';

    public const PRODUCTS_MANAGE = 'products.manage';

    public const QUESTIONNAIRE_MANAGE = 'questionnaire.manage';

    public const AUDIT_VIEW = 'audit.view';

    public const USERS_MANAGE = 'users.manage';

    public const ROLES_MANAGE = 'roles.manage';

    /** Roles that the application depends on by name: they cannot be renamed or deleted. */
    public const SYSTEM_ROLES = ['admin', 'worker'];

    /**
     * Permissions grouped by section, in display order.
     *
     * @return array<string, list<string>>
     */
    public static function groups(): array
    {
        return [
            'candidates' => [
                self::CANDIDATES_VIEW,
                self::CANDIDATES_VIEW_ALL,
                self::CANDIDATES_EDIT,
                self::CANDIDATES_INVITE,
                self::CANDIDATES_SIGN,
                self::CANDIDATES_DELETE,
            ],
            'documents' => [
                self::EMAIL_CONTRACTS_MANAGE,
                self::LIBRARY_MANAGE,
            ],
            'catalog' => [
                self::CATALOG_VIEW,
                self::AGENCIES_MANAGE,
                self::COMPANIES_MANAGE,
                self::PRODUCTS_MANAGE,
                self::QUESTIONNAIRE_MANAGE,
            ],
            'system' => [
                self::AUDIT_VIEW,
                self::USERS_MANAGE,
                self::ROLES_MANAGE,
            ],
        ];
    }

    /**
     * @return list<string>
     */
    public static function all(): array
    {
        return array_merge(...array_values(self::groups()));
    }

    /**
     * What a recruiter could do before permissions were enforced; given to the
     * worker role and pre-ticked when a new role is created.
     *
     * @return list<string>
     */
    public static function defaults(): array
    {
        return [
            self::CANDIDATES_VIEW,
            self::CANDIDATES_EDIT,
            self::CANDIDATES_INVITE,
            self::CANDIDATES_SIGN,
        ];
    }
}
