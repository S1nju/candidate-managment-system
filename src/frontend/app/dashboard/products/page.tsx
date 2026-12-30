"use client"

import { useState } from "react"
import useSWR from "swr"
import { catalogApi, type Company, type Product } from "@/services/api/catalog.api"
import { formsApi } from "@/services/api/forms.api"
import { useAuth } from "@/hooks/use-auth"
import { PERMISSIONS, usePermissions } from "@/hooks/use-permissions"
import { useToast } from "@/hooks/use-toast"
import { useLanguage } from "@/context/language-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Loader2, Package, Pencil, Plus, Trash2 } from "lucide-react"

const NONE = "none"

interface LibraryDoc {
  id: number
  name: string
}

export default function ProductsPage() {
  useAuth({ middleware: "auth" })
  const { can } = usePermissions()
  const canManage = can(PERMISSIONS.PRODUCTS_MANAGE)
  const { toast } = useToast()
  const { t } = useLanguage()

  const { data: products, mutate, isLoading } = useSWR<Product[]>("/api/products", () => catalogApi.getProducts())
  const { data: companies } = useSWR<Company[]>("/api/companies", () => catalogApi.getCompanies())
  const { data: grids } = useSWR<LibraryDoc[]>("/api/library-documents", () => formsApi.getLibraryDocuments())

  const [editing, setEditing] = useState<Product | null>(null)
  const [open, setOpen] = useState(false)
  const [companyId, setCompanyId] = useState<string>("")
  const [name, setName] = useState("")
  const [autoGridId, setAutoGridId] = useState<string>(NONE)
  const [vdiGridId, setVdiGridId] = useState<string>(NONE)
  const [saving, setSaving] = useState(false)

  const openDialog = (product: Product | null) => {
    setEditing(product)
    setCompanyId(product?.company_id ? String(product.company_id) : "")
    setName(product?.name ?? "")
    setAutoGridId(product?.default_auto_library_document_id ? String(product.default_auto_library_document_id) : NONE)
    setVdiGridId(product?.default_vdi_library_document_id ? String(product.default_vdi_library_document_id) : NONE)
    setOpen(true)
  }

  const errorToast = (error: any, fallback: string) =>
    toast({
      title: t("catalog.common.error"),
      description: error?.response?.data?.message || fallback,
      variant: "destructive",
    })

  const handleSave = async () => {
    if (!name.trim() || !companyId) return
    setSaving(true)
    const payload = {
      company_id: Number(companyId),
      name: name.trim(),
      default_auto_library_document_id: autoGridId === NONE ? null : Number(autoGridId),
      default_vdi_library_document_id: vdiGridId === NONE ? null : Number(vdiGridId),
    }
    try {
      if (editing) {
        await catalogApi.updateProduct(editing.id, payload)
      } else {
        await catalogApi.createProduct(payload)
      }
      toast({ title: t("catalog.common.saved") })
      setOpen(false)
      mutate()
    } catch (error) {
      errorToast(error, t("catalog.common.save_failed"))
    } finally {
      setSaving(false)
    }
  }

  // Grouped by company so "Free" of GOVAD and "Free" of JUSTCOST sit apart.
  const sortedProducts = [...(products ?? [])].sort(
    (a, b) =>
      (a.company?.name ?? "\uffff").localeCompare(b.company?.name ?? "\uffff") || a.name.localeCompare(b.name),
  )
  const companyLocked = !!editing && (editing.offers_count ?? 0) > 0

  const handleDelete = async (product: Product) => {
    if (!confirm(t("catalog.products.confirm_delete"))) return
    try {
      await catalogApi.deleteProduct(product.id)
      toast({ title: t("catalog.common.deleted") })
      mutate()
    } catch (error) {
      errorToast(error, t("catalog.common.delete_failed"))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("catalog.products.title")}</h1>
          <p className="text-muted-foreground">{t("catalog.products.subtitle")}</p>
        </div>
        {canManage && (
          <Button className="flex items-center gap-2" onClick={() => openDialog(null)}>
            <Plus className="h-4 w-4" />
            {t("catalog.products.add")}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : !products?.length ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">{t("catalog.products.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("catalog.products.company")}</TableHead>
                <TableHead>{t("catalog.common.name")}</TableHead>
                <TableHead>{t("catalog.products.default_grid_auto")}</TableHead>
                <TableHead>{t("catalog.products.default_grid_vdi")}</TableHead>
                <TableHead />
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedProducts.map((product) => (
                <TableRow key={product.id}>
                  <TableCell>
                    {product.company ? (
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: product.company.color ?? "#3b82f6" }}
                        />
                        {product.company.name}
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic">{t("catalog.products.no_company")}</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {product.default_auto_grid?.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {product.default_vdi_grid?.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {t("catalog.products.offers_count").replace("{count}", String(product.offers_count ?? 0))}
                  </TableCell>
                  <TableCell className="text-right">
                    {canManage && <>
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => openDialog(product)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-destructive"
                      onClick={() => handleDelete(product)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    </>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t("catalog.common.edit") : t("catalog.products.add")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("catalog.products.company")}</Label>
              <Select value={companyId} onValueChange={setCompanyId} disabled={companyLocked}>
                <SelectTrigger>
                  <SelectValue placeholder={t("catalog.products.company_placeholder")} />
                </SelectTrigger>
                <SelectContent>
                  {(companies ?? []).map((company) => (
                    <SelectItem key={company.id} value={String(company.id)}>
                      {company.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {companyLocked && <p className="text-xs text-muted-foreground">{t("catalog.products.company_locked")}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-name">{t("catalog.common.name")}</Label>
              <Input
                id="product-name"
                value={name}
                placeholder={t("catalog.products.name_placeholder")}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([
                  ["auto", autoGridId, setAutoGridId],
                  ["vdi", vdiGridId, setVdiGridId],
                ] as const).map(([status, value, setValue]) => (
                  <div key={status} className="space-y-2">
                    <Label>{t(`catalog.products.default_grid_${status}`)}</Label>
                    <Select value={value} onValueChange={setValue}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t("catalog.agencies.no_grid")}</SelectItem>
                        {(grids ?? []).map((doc) => (
                          <SelectItem key={doc.id} value={String(doc.id)}>
                            {doc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t("catalog.products.default_grid_hint")}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("catalog.common.cancel")}
            </Button>
            <Button onClick={handleSave} disabled={saving || !name.trim() || !companyId}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? t("catalog.common.save") : t("catalog.common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
