"use client"

import { useCallback } from "react"
import { useAuth } from "@/hooks/use-auth"

/** Mirrors App\Modules\Users\Support\Permissions on the backend. */
export const PERMISSIONS = {
  CANDIDATES_VIEW: "candidates.view",
  CANDIDATES_VIEW_ALL: "candidates.view_all",
  CANDIDATES_EDIT: "candidates.edit",
  CANDIDATES_INVITE: "candidates.invite",
  CANDIDATES_SIGN: "candidates.sign",
  CANDIDATES_DELETE: "candidates.delete",
  EMAIL_CONTRACTS_MANAGE: "email_contracts.manage",
  LIBRARY_MANAGE: "library.manage",
  CATALOG_VIEW: "catalog.view",
  AGENCIES_MANAGE: "agencies.manage",
  COMPANIES_MANAGE: "companies.manage",
  PRODUCTS_MANAGE: "products.manage",
  QUESTIONNAIRE_MANAGE: "questionnaire.manage",
  AUDIT_VIEW: "audit.view",
  USERS_MANAGE: "users.manage",
  ROLES_MANAGE: "roles.manage",
} as const

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/** Any of these lets a user open the catalog pages (read-only at least). */
export const CATALOG_READ: Permission[] = [
  PERMISSIONS.CATALOG_VIEW,
  PERMISSIONS.AGENCIES_MANAGE,
  PERMISSIONS.COMPANIES_MANAGE,
  PERMISSIONS.PRODUCTS_MANAGE,
  PERMISSIONS.QUESTIONNAIRE_MANAGE,
]

/** Translation key for a permission name: dots would split the t() path. */
export const permissionKey = (permission: string) => permission.replace(/\./g, "_")

type AuthUser = { roles?: { name: string }[]; abilities?: string[] } | undefined

export function userCan(user: AuthUser, permission: Permission): boolean {
  if (!user) return false
  if (user.roles?.some((r) => r.name === "admin")) return true
  return user.abilities?.includes(permission) ?? false
}

/**
 * UI-side permission checks. The backend enforces the same rules,
 * this only hides actions the user cannot perform.
 */
export function usePermissions() {
  const { user, isLoading } = useAuth()

  const can = useCallback((permission: Permission) => userCan(user, permission), [user])
  const canAny = useCallback((permissions: Permission[]) => permissions.some((p) => userCan(user, p)), [user])

  return {
    user,
    isLoading,
    isAdmin: !!user?.roles?.some((r: { name: string }) => r.name === "admin"),
    can,
    canAny,
  }
}
