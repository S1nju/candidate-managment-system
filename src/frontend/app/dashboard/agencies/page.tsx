"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { catalogApi, type Agency, type Company, type OfferCell, type Product } from "@/services/api/catalog.api"
import { formsApi } from "@/services/api/forms.api"
import { usersApi } from "@/services/api/users.api"
import { useAuth } from "@/hooks/use-auth"
import { PERMISSIONS, usePermissions } from "@/hooks/use-permissions"
import { useToast } from "@/hooks/use-toast"
import { useLanguage } from "@/context/language-context"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { QRCodeCanvas } from "qrcode.react"
import { Copy, Download, FileText, Loader2, MapPin, Plus, Save, Trash2 } from "lucide-react"

const NONE = "none"
/** Built-in roles; an agency is only ever linked to a custom (manager) role. */
const SYSTEM_ROLES = ["admin", "worker"]

interface NamedItem {
  id: number
  name: string
}

type WorkStatus = "auto" | "vdi"

/** Grids of one offer, per candidate contract type (null = no grid). */
type CellGrids = Record<WorkStatus, number | null>

/** Matrix cell key → grids of the offer. Absent key = no offer. */
type Matrix = Record<string, CellGrids>

const WORK_STATUSES: WorkStatus[] = ["auto", "vdi"]

const cellKey = (companyId: number, productId: number) => `${companyId}-${productId}`

const asList = (data: any) => (Array.isArray(data) ? data : (data?.data ?? []))

export default function AgenciesPage() {
  useAuth({ middleware: "auth" })
  const { can } = usePermissions()
  const canManage = can(PERMISSIONS.AGENCIES_MANAGE)
  const { toast } = useToast()
  const { t } = useLanguage()

  const { data: agencies, mutate: mutateAgencies, isLoading } = useSWR<Agency[]>("/api/agencies", () =>
    catalogApi.getAgencies(),
  )
  const { data: companies } = useSWR<Company[]>("/api/companies", () => catalogApi.getCompanies())
  const { data: products } = useSWR<Product[]>("/api/products", () => catalogApi.getProducts())
  const { data: grids } = useSWR<NamedItem[]>("/api/library-documents", () => formsApi.getLibraryDocuments())
  const { data: roles } = useSWR<NamedItem[]>("/api/admin/roles", async () => asList(await usersApi.admin.getRoles()))

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const { data: agency, mutate: mutateAgency } = useSWR<Agency>(
    selectedId ? `/api/agencies/${selectedId}` : null,
    () => catalogApi.getAgency(selectedId!),
  )

  // Pick the first agency once the list arrives.
  useEffect(() => {
    if (selectedId === null && agencies?.length) setSelectedId(agencies[0].id)
  }, [agencies, selectedId])

  const errorToast = (error: any, fallback: string) =>
    toast({
      title: t("catalog.common.error"),
      description: error?.response?.data?.message || fallback,
      variant: "destructive",
    })

  const refresh = () => {
    mutateAgencies()
    mutateAgency()
  }

  // ---- Create ----
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState("")
  const [creating, setCreating] = useState(false)

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreating(true)
    try {
      const created = await catalogApi.createAgency({ name: newName.trim() })
      toast({ title: t("catalog.common.saved") })
      setCreateOpen(false)
      setNewName("")
      await mutateAgencies()
      setSelectedId(created.id)
    } catch (error) {
      errorToast(error, t("catalog.common.save_failed"))
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (target: Agency) => {
    if (!confirm(t("catalog.agencies.confirm_delete"))) return
    try {
      await catalogApi.deleteAgency(target.id)
      toast({ title: t("catalog.common.deleted") })
      setSelectedId(null)
      mutateAgencies()
    } catch (error) {
      errorToast(error, t("catalog.common.delete_failed"))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("catalog.agencies.title")}</h1>
          <p className="text-muted-foreground">{t("catalog.agencies.subtitle")}</p>
        </div>
        {canManage && (
          <Button className="flex items-center gap-2" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("catalog.agencies.add")}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : !agencies?.length ? (
        <Card>
          <CardContent className="p-12 text-center">
            <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">{t("catalog.agencies.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
          {/* Agency list */}
          <Card>
            <CardContent className="p-2">
              {agencies.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left rounded-md px-3 py-2 transition-colors ${
                    selectedId === item.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{item.name}</span>
                    {item.status === "inactive" && (
                      <Badge variant="secondary" className="text-[10px]">
                        {t("catalog.agencies.inactive")}
                      </Badge>
                    )}
                  </div>
                  <p className={`text-xs ${selectedId === item.id ? "opacity-80" : "text-muted-foreground"}`}>
                    {t("catalog.agencies.offers_count").replace("{count}", String(item.offers_count ?? 0))} ·{" "}
                    {t("catalog.agencies.candidates_count").replace("{count}", String(item.candidates_count ?? 0))}
                  </p>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Selected agency */}
          {agency ? (
            <fieldset disabled={!canManage} className="space-y-6">
              <AgencySettings
                key={`settings-${agency.id}`}
                agency={agency}
                roles={roles ?? []}
                onSaved={refresh}
                onDelete={() => handleDelete(agency)}
                onError={errorToast}
              />
              <OfferMatrix
                key={`matrix-${agency.id}`}
                agency={agency}
                companies={companies ?? []}
                products={products ?? []}
                grids={grids ?? []}
                onSaved={refresh}
                onError={errorToast}
              />
            </fieldset>
          ) : (
            <div className="flex justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("catalog.agencies.add")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="agency-name">{t("catalog.common.name")}</Label>
            <Input
              id="agency-name"
              value={newName}
              placeholder={t("catalog.agencies.name_placeholder")}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t("catalog.common.cancel")}
            </Button>
            <Button onClick={handleCreate} disabled={creating || !newName.trim()}>
              {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("catalog.common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AgencySettings({
  agency,
  roles,
  onSaved,
  onDelete,
  onError,
}: {
  agency: Agency
  roles: NamedItem[]
  onSaved: () => void
  onDelete: () => void
  onError: (error: any, fallback: string) => void
}) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [name, setName] = useState(agency.name)
  const [status, setStatus] = useState(agency.status)
  const customRoles = roles.filter((role) => !SYSTEM_ROLES.includes(role.name))
  // A legacy link to a system role is shown as "none" and cleared on save.
  const [roleId, setRoleId] = useState(
    agency.role_id && agency.role && !SYSTEM_ROLES.includes(agency.role.name) ? String(agency.role_id) : NONE,
  )
  const [kyc, setKyc] = useState(agency.kyc_enabled)
  const [saving, setSaving] = useState(false)

  const publicLink = typeof window !== "undefined" ? `${window.location.origin}/apply/${agency.uuid}` : ""

  const copyLink = async () => {
    await navigator.clipboard.writeText(publicLink)
    toast({ title: t("catalog.agencies.link_copied") })
  }

  // Rendered at 1024px so the downloaded PNG stays sharp once printed.
  const qrId = `agency-qr-${agency.id}`
  const slug = agency.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()
  const downloadQr = () => {
    const canvas = document.getElementById(qrId) as HTMLCanvasElement | null
    if (!canvas) return
    const link = document.createElement("a")
    link.download = `qr-agence-${slug}.png`
    link.href = canvas.toDataURL("image/png")
    link.click()
  }

  const [posterLoading, setPosterLoading] = useState(false)
  const downloadPoster = async () => {
    setPosterLoading(true)
    try {
      const blob = await catalogApi.downloadAgencyPoster(agency.id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `affiche-agence-${slug}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      onError(error, t("catalog.agencies.poster_failed"))
    } finally {
      setPosterLoading(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await catalogApi.updateAgency(agency.id, {
        name: name.trim(),
        status,
        role_id: roleId === NONE ? null : Number(roleId),
        kyc_enabled: kyc,
      })
      toast({ title: t("catalog.common.saved") })
      onSaved()
    } catch (error) {
      onError(error, t("catalog.common.save_failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle>{agency.name}</CardTitle>
          <CardDescription>{t("catalog.agencies.settings")}</CardDescription>
        </div>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive" onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>{t("catalog.agencies.public_link")}</Label>
          <div className="flex gap-2">
            <Input readOnly value={publicLink} className="font-mono text-xs" />
            <Button variant="outline" onClick={copyLink} className="shrink-0">
              <Copy className="h-4 w-4 mr-2" />
              {t("catalog.agencies.copy_link")}
            </Button>
          </div>
          {status === "inactive" && (
            <p className="text-xs text-muted-foreground">{t("catalog.agencies.inactive_hint")}</p>
          )}
        </div>

        {publicLink && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-lg border p-4">
            <div className="rounded-md bg-white p-2">
              <QRCodeCanvas
                id={qrId}
                value={publicLink}
                size={1024}
                marginSize={2}
                level="M"
                style={{ width: 144, height: 144 }}
              />
            </div>
            <div className="space-y-2">
              <p className="font-medium">{t("catalog.agencies.qr_title")}</p>
              <p className="text-sm text-muted-foreground">{t("catalog.agencies.qr_hint")}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={downloadQr}>
                  <Download className="h-4 w-4 mr-2" />
                  {t("catalog.agencies.qr_download")}
                </Button>
                <Button variant="outline" size="sm" onClick={downloadPoster} disabled={posterLoading}>
                  {posterLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
                  {t("catalog.agencies.poster_download")}
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="agency-edit-name">{t("catalog.common.name")}</Label>
            <Input id="agency-edit-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("catalog.agencies.status")}</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as Agency["status"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{t("catalog.agencies.active")}</SelectItem>
                <SelectItem value="inactive">{t("catalog.agencies.inactive")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("catalog.agencies.role")}</Label>
            <Select value={roleId} onValueChange={setRoleId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("catalog.common.none")}</SelectItem>
                {customRoles.map((role) => (
                  <SelectItem key={role.id} value={String(role.id)}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md border p-3">
          <Label htmlFor="agency-kyc">{t("catalog.agencies.kyc")}</Label>
          <Switch id="agency-kyc" checked={kyc} onCheckedChange={setKyc} />
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            {t("catalog.common.save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function OfferMatrix({
  agency,
  companies,
  products,
  grids,
  onSaved,
  onError,
}: {
  agency: Agency
  companies: Company[]
  products: Product[]
  grids: NamedItem[]
  onSaved: () => void
  onError: (error: any, fallback: string) => void
}) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [matrix, setMatrix] = useState<Matrix>(() => {
    const initial: Matrix = {}
    for (const offer of agency.offers ?? []) {
      initial[cellKey(offer.company_id, offer.product_id)] = {
        auto: offer.auto_library_document_id,
        vdi: offer.vdi_library_document_id,
      }
    }
    return initial
  })

  const toggle = (company: Company, product: Product, checked: boolean) => {
    setMatrix((prev) => {
      const next = { ...prev }
      const key = cellKey(company.id, product.id)
      if (checked) {
        next[key] = {
          auto: product.default_auto_library_document_id ?? null,
          vdi: product.default_vdi_library_document_id ?? null,
        }
      } else {
        delete next[key]
      }
      return next
    })
  }

  const setGrid = (company: Company, product: Product, status: WorkStatus, value: string) => {
    const key = cellKey(company.id, product.id)
    setMatrix((prev) => ({ ...prev, [key]: { ...prev[key], [status]: value === NONE ? null : Number(value) } }))
  }

  const handleSave = async () => {
    const offers: OfferCell[] = Object.entries(matrix).map(([key, cellGrids]) => {
      const [companyId, productId] = key.split("-").map(Number)
      return {
        company_id: companyId,
        product_id: productId,
        auto_library_document_id: cellGrids.auto,
        vdi_library_document_id: cellGrids.vdi,
      }
    })
    setSaving(true)
    try {
      await catalogApi.syncOffers(agency.id, offers)
      toast({ title: t("catalog.common.saved") })
      onSaved()
    } catch (error) {
      onError(error, t("catalog.common.save_failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("catalog.agencies.matrix_title")}</CardTitle>
        <CardDescription>{t("catalog.agencies.matrix_subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!companies.length || !products.length ? (
          <p className="text-sm text-muted-foreground italic">{t("catalog.agencies.matrix_empty")}</p>
        ) : (
          <>
            <div className="space-y-4">
              {companies.map((company) => (
                <div key={company.id} className="rounded-lg border">
                  <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: company.color ?? "#3b82f6" }}
                    />
                    <span className="font-semibold">{company.name}</span>
                  </div>
                  <div className="divide-y">
                    {!products.some((product) => product.company_id === company.id) && (
                      <p className="px-4 py-2 text-sm text-muted-foreground italic">
                        {t("catalog.agencies.company_no_products")}
                      </p>
                    )}
                    {products.filter((product) => product.company_id === company.id).map((product) => {
                      const key = cellKey(company.id, product.id)
                      const active = key in matrix
                      const checkboxId = `offer-${key}`
                      return (
                        <div key={product.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
                          <div className="flex items-center gap-2 w-48 shrink-0">
                            <Checkbox
                              id={checkboxId}
                              checked={active}
                              onCheckedChange={(checked) => toggle(company, product, checked === true)}
                            />
                            <Label htmlFor={checkboxId} className="cursor-pointer">
                              {product.name}
                            </Label>
                          </div>
                          {active && (
                            <div className="flex flex-1 flex-wrap gap-3">
                              {WORK_STATUSES.map((status) => {
                                const gridId = matrix[key][status]
                                return (
                                  <div key={status} className="flex min-w-56 flex-1 items-center gap-2">
                                    <span className="w-10 shrink-0 rounded bg-muted px-1.5 py-0.5 text-center text-[11px] font-semibold uppercase text-muted-foreground">
                                      {status}
                                    </span>
                                    <Select
                                      value={gridId ? String(gridId) : NONE}
                                      onValueChange={(value) => setGrid(company, product, status, value)}
                                    >
                                      <SelectTrigger className="h-8" aria-label={t(`catalog.agencies.grid_${status}`)}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value={NONE}>{t("catalog.agencies.no_grid")}</SelectItem>
                                        {grids.map((doc) => (
                                          <SelectItem key={doc.id} value={String(doc.id)}>
                                            {doc.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {t("catalog.agencies.save_matrix")}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
