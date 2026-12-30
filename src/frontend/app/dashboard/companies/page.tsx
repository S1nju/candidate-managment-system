"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { catalogApi, type Company, type FormSectionsSummary, type ProductSection } from "@/services/api/catalog.api"
import { formsApi } from "@/services/api/forms.api"
import { useAuth } from "@/hooks/use-auth"
import { PERMISSIONS, usePermissions } from "@/hooks/use-permissions"
import { useToast } from "@/hooks/use-toast"
import { useLanguage } from "@/context/language-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ColorPicker } from "@/components/forms/color-picker"
import { FormContractManager } from "@/components/forms/form-contract-manager"
import { Building2, FileText, ListChecks, Loader2, Pencil, Plus, Trash2 } from "lucide-react"

const DEFAULT_COLOR = "#3b82f6"

interface FormField {
  id?: string
  name: string
  label: string
}

export default function CompaniesPage() {
  useAuth({ middleware: "auth" })
  const { can, canAny } = usePermissions()
  const canManage = can(PERMISSIONS.COMPANIES_MANAGE)
  const canEditQuestions = canAny([PERMISSIONS.QUESTIONNAIRE_MANAGE, PERMISSIONS.COMPANIES_MANAGE, PERMISSIONS.PRODUCTS_MANAGE])
  const { toast } = useToast()
  const { t } = useLanguage()

  const { data: companies, mutate, isLoading } = useSWR<Company[]>("/api/companies", () => catalogApi.getCompanies())
  const router = useRouter()
  const { data: forms } = useSWR<any[]>("/api/forms", () => formsApi.getForms())
  const { data: sections } = useSWR<FormSectionsSummary>("/api/form-sections", () => catalogApi.getFormSections())

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const selected = companies?.find((c) => c.id === selectedId) ?? null

  const { data: productSections } = useSWR<ProductSection[]>(
    selectedId ? `/api/companies/${selectedId}/product-sections` : null,
    () => catalogApi.getProductSections(selectedId!),
  )
  const [openingProduct, setOpeningProduct] = useState<number | null>(null)

  const openProductQuestions = async (productId: number) => {
    if (!selectedId) return
    setOpeningProduct(productId)
    try {
      const { form_id } = await catalogApi.ensureProductSection(selectedId, productId)
      router.push(`/dashboard/forms/${form_id}/edit`)
    } catch (error) {
      errorToast(error, t("catalog.common.error"))
      setOpeningProduct(null)
    }
  }

  // Contract variables: the agency questionnaire (base, AUTO, VDI, this
  // company's product questions), then fields of older standalone forms.
  const fields = useMemo<FormField[]>(() => {
    const byName = new Map<string, FormField>()
    const sources = [
      ...(sections?.sections ?? []),
      ...(productSections ?? []),
      ...(forms ?? []),
    ]
    for (const form of sources) {
      for (const field of (form.fields ?? []) as any[]) {
        if (field?.name && !byName.has(field.name)) {
          byName.set(field.name, { id: field.id ? String(field.id) : undefined, name: field.name, label: field.label ?? field.name })
        }
      }
    }
    return Array.from(byName.values())
  }, [forms, sections, productSections])

  const [editing, setEditing] = useState<Company | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [saving, setSaving] = useState(false)

  const openDialog = (company: Company | null) => {
    setEditing(company)
    setName(company?.name ?? "")
    setColor(company?.color ?? DEFAULT_COLOR)
    setOpen(true)
  }

  const errorToast = (error: any, fallback: string) =>
    toast({
      title: t("catalog.common.error"),
      description: error?.response?.data?.message || fallback,
      variant: "destructive",
    })

  const handleSave = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      if (editing) {
        await catalogApi.updateCompany(editing.id, { name: name.trim(), color })
      } else {
        const created = await catalogApi.createCompany({ name: name.trim(), color })
        setSelectedId(created.id)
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

  const handleDelete = async (company: Company) => {
    if (!confirm(t("catalog.companies.confirm_delete"))) return
    try {
      await catalogApi.deleteCompany(company.id)
      toast({ title: t("catalog.common.deleted") })
      if (selectedId === company.id) setSelectedId(null)
      mutate()
    } catch (error) {
      errorToast(error, t("catalog.common.delete_failed"))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("catalog.companies.title")}</h1>
          <p className="text-muted-foreground">{t("catalog.companies.subtitle")}</p>
        </div>
        {canManage && (
          <Button className="flex items-center gap-2" onClick={() => openDialog(null)}>
            <Plus className="h-4 w-4" />
            {t("catalog.companies.add")}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : !companies?.length ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">{t("catalog.companies.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {companies.map((company) => (
            <Card
              key={company.id}
              className={`transition-shadow hover:shadow-lg ${selectedId === company.id ? "ring-2 ring-primary" : ""}`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: company.color ?? DEFAULT_COLOR }}
                    />
                    {company.name}
                  </CardTitle>
                  {canManage && <div className="flex">
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => openDialog(company)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-destructive"
                      onClick={() => handleDelete(company)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>{t("catalog.companies.contracts_count").replace("{count}", String(company.contracts_count ?? 0))}</p>
                  <p>{t("catalog.companies.offers_count").replace("{count}", String(company.offers_count ?? 0))}</p>
                </div>
                <Button
                  variant={selectedId === company.id ? "default" : "outline"}
                  size="sm"
                  className="w-full"
                  onClick={() => setSelectedId(selectedId === company.id ? null : company.id)}
                >
                  <FileText className="h-4 w-4 mr-2" />
                  {t("catalog.companies.manage_contracts")}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selected && (
        <div className="space-y-4 pt-4 border-t">
          <h2 className="text-xl font-semibold">
            {t("catalog.companies.contracts_title").replace("{name}", selected.name)}
          </h2>
          <fieldset disabled={!canManage} className="contents">
          <FormContractManager
            key={selected.id}
            basePath={catalogApi.companyContractsPath(selected.id)}
            fields={fields}
            hideAnnexRules
          />
          </fieldset>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ListChecks className="h-5 w-5 text-primary" />
                {t("questionnaire.product_questions")}
              </CardTitle>
              <p className="text-sm text-muted-foreground">{t("questionnaire.product_questions_desc")}</p>
            </CardHeader>
            <CardContent className="divide-y">
              {(productSections ?? []).map((product) => (
                <div key={product.product_id} className="flex items-center justify-between gap-4 py-2">
                  <div>
                    <p className="font-medium">{product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {product.fields_count > 0
                        ? `${product.fields_count} ${t("questionnaire.fields")}`
                        : t("questionnaire.no_questions")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={openingProduct !== null || !canEditQuestions}
                    onClick={() => openProductQuestions(product.product_id)}
                  >
                    {openingProduct === product.product_id
                      ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      : <Pencil className="h-4 w-4 mr-2" />}
                    {t("questionnaire.questions")}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t("catalog.common.edit") : t("catalog.companies.add")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="company-name">{t("catalog.common.name")}</Label>
              <Input
                id="company-name"
                value={name}
                placeholder={t("catalog.companies.name_placeholder")}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("catalog.companies.color")}</Label>
              <ColorPicker value={color} onChange={setColor} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("catalog.common.cancel")}
            </Button>
            <Button onClick={handleSave} disabled={saving || !name.trim()}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? t("catalog.common.save") : t("catalog.common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
