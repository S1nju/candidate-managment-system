"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { Shield, Plus, Trash2, Loader2, Pencil, Users, Lock } from "lucide-react"
import { useLanguage } from "@/context/language-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { usersApi } from "@/services/api/users.api"
import { permissionKey, PERMISSIONS, usePermissions } from "@/hooks/use-permissions"

interface Role {
    id: number
    name: string
    users_count?: number
    permissions?: { name: string }[]
}

type Catalog = { groups: Record<string, string[]>; defaults: string[] }

const SYSTEM_ROLES = ["admin", "worker"]

export default function RolesPage() {
    const { t } = useLanguage()
    const { toast } = useToast()
    const { can } = usePermissions()
    const canManageRoles = can(PERMISSIONS.ROLES_MANAGE)

    const { data: roles, isLoading, mutate } = useSWR<Role[]>("/api/admin/roles", () => usersApi.admin.getRoles())
    const { data: catalog } = useSWR<Catalog>("/api/admin/permissions", () => usersApi.admin.getPermissions())

    // null = dialog closed, no id = creating, id = editing
    const [editing, setEditing] = useState<{ id?: number; name: string; permissions: string[]; originalName?: string } | null>(null)
    const [saving, setSaving] = useState(false)

    const allPermissions = catalog ? Object.values(catalog.groups).flat() : []
    const isAdminRole = editing?.originalName === "admin"
    const isSystemRole = !!editing?.originalName && SYSTEM_ROLES.includes(editing.originalName)

    const openCreate = () => setEditing({ name: "", permissions: catalog?.defaults ?? [] })
    const openEdit = (role: Role) =>
        setEditing({
            id: role.id,
            name: role.name,
            originalName: role.name,
            permissions: role.name === "admin" ? allPermissions : (role.permissions ?? []).map((p) => p.name),
        })

    const toggle = (permission: string, checked: boolean) =>
        setEditing((prev) =>
            prev && {
                ...prev,
                permissions: checked
                    ? [...new Set([...prev.permissions, permission])]
                    : prev.permissions.filter((p) => p !== permission),
            }
        )

    const toggleGroup = (permissions: string[], checked: boolean) =>
        setEditing((prev) =>
            prev && {
                ...prev,
                permissions: checked
                    ? [...new Set([...prev.permissions, ...permissions])]
                    : prev.permissions.filter((p) => !permissions.includes(p)),
            }
        )

    const fail = (error: any) =>
        toast({
            title: t("roles.toasts.failed"),
            description: error?.response?.data?.message,
            variant: "destructive",
        })

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!editing || !editing.name.trim()) return

        setSaving(true)
        try {
            if (editing.id) {
                await usersApi.admin.updateRole(editing.id, {
                    ...(isSystemRole ? {} : { name: editing.name.trim() }),
                    permissions: editing.permissions,
                })
                toast({ title: t("roles.toasts.updated") })
            } else {
                await usersApi.admin.createRole({ name: editing.name.trim(), permissions: editing.permissions })
                toast({ title: t("roles.toasts.created") })
            }
            await mutate()
            setEditing(null)
        } catch (error) {
            fail(error)
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async (role: Role) => {
        if (!confirm(t("roles.confirm_delete").replace("{name}", role.name))) return
        try {
            await usersApi.admin.deleteRole(role.id)
            await mutate()
            toast({ title: t("roles.toasts.deleted") })
        } catch (error) {
            fail(error)
        }
    }

    if (isLoading) return <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight">{t("roles.title")}</h2>
                    <p className="text-muted-foreground">{t("roles.subtitle")}</p>
                </div>
                {canManageRoles && (
                    <Button className="gap-2" onClick={openCreate} disabled={!catalog}>
                        <Plus className="h-4 w-4" />
                        {t("roles.create")}
                    </Button>
                )}
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {roles?.map((role) => {
                    const isSystem = SYSTEM_ROLES.includes(role.name)
                    const count = role.permissions?.length ?? 0
                    return (
                        <Card key={role.id}>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-lg font-semibold">{role.name}</CardTitle>
                                <Shield className={`h-4 w-4 ${isSystem ? "text-primary" : "text-muted-foreground"}`} />
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex flex-wrap gap-2">
                                    <Badge variant={isSystem ? "default" : "secondary"} className="font-normal">
                                        {isSystem ? t("roles.system_role") : t("roles.custom_role")}
                                    </Badge>
                                    <Badge variant="outline" className="gap-1 font-normal">
                                        <Users className="h-3 w-3" />
                                        {t("roles.users_count").replace("{count}", String(role.users_count ?? 0))}
                                    </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    {role.name === "admin"
                                        ? t("roles.all_permissions")
                                        : t("roles.permissions_count")
                                              .replace("{count}", String(count))
                                              .replace("{total}", String(allPermissions.length))}
                                </p>
                                {canManageRoles && (
                                    <div className="flex justify-end gap-1">
                                        <Button variant="ghost" size="sm" className="gap-1" onClick={() => openEdit(role)} disabled={!catalog}>
                                            <Pencil className="h-4 w-4" />
                                            {t("roles.edit")}
                                        </Button>
                                        {!isSystem && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={t("roles.delete")}
                                                className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive/90"
                                                onClick={() => handleDelete(role)}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )
                })}
            </div>

            <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{editing?.id ? t("roles.edit_title") : t("roles.create_title")}</DialogTitle>
                        <DialogDescription>{t("roles.form_description")}</DialogDescription>
                    </DialogHeader>

                    {editing && catalog && (
                        <form onSubmit={handleSave} className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="role-name">{t("roles.name")}</Label>
                                <Input
                                    id="role-name"
                                    placeholder={t("roles.name_placeholder")}
                                    value={editing.name}
                                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                    disabled={isSystemRole}
                                    autoFocus={!isSystemRole}
                                    required
                                />
                                {isSystemRole && <p className="text-xs text-muted-foreground">{t("roles.rename_locked")}</p>}
                            </div>

                            {isAdminRole ? (
                                <p className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
                                    <Lock className="h-4 w-4 shrink-0" />
                                    {t("roles.admin_locked")}
                                </p>
                            ) : (
                                <>
                                    <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">{t("roles.agency_hint")}</p>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        {Object.entries(catalog.groups).map(([group, permissions]) => {
                                            const checkedCount = permissions.filter((p) => editing.permissions.includes(p)).length
                                            const groupState = checkedCount === permissions.length ? true : checkedCount > 0 ? "indeterminate" : false
                                            return (
                                                <fieldset key={group} className="space-y-2 rounded-md border p-3">
                                                    <legend className="px-1 text-sm font-semibold">{t(`roles.groups.${group}`)}</legend>
                                                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                                        <Checkbox
                                                            checked={groupState}
                                                            onCheckedChange={(checked) => toggleGroup(permissions, checked === true)}
                                                        />
                                                        {t("roles.select_all")}
                                                    </label>
                                                    {permissions.map((permission) => (
                                                        <label key={permission} className="flex items-start gap-2 text-sm">
                                                            <Checkbox
                                                                className="mt-0.5"
                                                                checked={editing.permissions.includes(permission)}
                                                                onCheckedChange={(checked) => toggle(permission, checked === true)}
                                                            />
                                                            <span>{t(`roles.permissions.${permissionKey(permission)}`)}</span>
                                                        </label>
                                                    ))}
                                                </fieldset>
                                            )
                                        })}
                                    </div>
                                </>
                            )}

                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                                    {t("roles.cancel")}
                                </Button>
                                <Button type="submit" disabled={saving || isAdminRole}>
                                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    {t("roles.save")}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
