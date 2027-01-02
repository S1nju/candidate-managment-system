"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, Copy, FileSpreadsheet, Save } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLanguage } from "@/context/language-context"
import { useToast } from "@/hooks/use-toast"
import { candidatesApi } from "@/services/api/candidates.api"

/** Keys stored in `candidate.data`, filled in by an admin on this card only. */
export const EXPORT_DATA_KEYS = ["tds_number", "tds_issued_at", "id_expiry_date"]

const FIRST_NAME_RE = /pr[eé]nom|first[\s_-]?name|given[\s_-]?name/i
const LAST_NAME_RE = /^(last[\s_-]?name|nom([\s_-]?de[\s_-]?famille)?|surname|family[\s_-]?name)$/i

const upper = (v: unknown) => (v ?? "").toString().replace(/\s+/g, " ").trim().toLocaleUpperCase("fr-FR")

/** ISO date → DD/MM/YYYY (read as a date by Excel FR). Anything else is kept as is. */
function frDate(v: unknown): string {
    if (!v) return ""
    const m = v.toString().match(/^(\d{4})-(\d{2})-(\d{2})/)
    return m ? `${m[3]}/${m[2]}/${m[1]}` : v.toString()
}

/** Digits grouped by spaces so Excel keeps them as text (no lost leading 0, no 2,9E+14). */
function groupDigits(v: unknown, groups: number[]): string {
    const raw = (v ?? "").toString().trim()
    const digits = raw.replace(/\D/g, "")
    if (!digits || digits.length !== groups.reduce((a, b) => a + b, 0)) return raw
    let i = 0
    return groups.map(n => digits.slice(i, (i += n))).join(" ")
}

function formatPhone(v: unknown): string {
    const raw = (v ?? "").toString().trim()
    const digits = raw.replace(/\D/g, "")
    return digits.length === 10 && !raw.startsWith("+") ? digits.replace(/(\d{2})(?=\d)/g, "$1 ") : raw
}

function genderLetter(v: unknown): string {
    const g = (v ?? "").toString().trim().toLowerCase()
    if (!g) return ""
    if (/^(madame|mme|mademoiselle|mlle|femme|f|female|woman)\b/.test(g)) return "F"
    if (/^(monsieur|m\.?|mr|homme|h|male|man)\b/.test(g)) return "M"
    return upper(v)
}

function findData(data: Record<string, any>, re: RegExp): string {
    const key = Object.keys(data).find(k => re.test(k))
    const raw = key ? data[key] : ""
    return (Array.isArray(raw) ? raw.join(" ") : (raw ?? "")).toString().trim()
}

/** NOM PRÉNOM from the form fields, falling back to `candidate.name`. */
function lastFirst(candidate: any): string {
    const data = candidate?.data ?? {}
    const first = findData(data, FIRST_NAME_RE)
    const last = findData(data, LAST_NAME_RE)
    if (last) return [last, first].filter(Boolean).join(" ")
    const name = (candidate?.name ?? "").toString().trim()
    if (!first) return name
    // `name` may already hold "Prénom Nom": take the first name out and put it last
    const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const rest = name.replace(new RegExp(escaped, "i"), "").trim()
    return [rest, first].filter(Boolean).join(" ")
}

export type ExportValues = {
    animator_name: string
    start_date: string
    tds_number: string
    tds_issued_at: string
    id_expiry_date: string
}

/** One value per Excel cell, in the order expected for VDI or AUTO candidates. */
export function buildExportCells(candidate: any, extra: ExportValues): string[] {
    const data = candidate?.data ?? {}
    const isVdi = candidate?.work_status === "vdi"
    const products = (candidate?.offers ?? []).map((o: any) => o?.product?.name).filter(Boolean)

    const cells = [
        lastFirst(candidate),
        "ACTIF",
        genderLetter(candidate?.gender ?? data.gender),
        candidate?.agency?.name ?? candidate?.recruitment_city ?? "",
        extra.animator_name,
        products.length ? products.join(", ") : (candidate?.product_justcost ?? data.product_justcost ?? ""),
        frDate(extra.start_date),
        "",
        formatPhone(candidate?.phone ?? data.phone),
        candidate?.email ?? data.email ?? "",
        ...(isVdi ? [groupDigits(candidate?.social_security_number ?? data.social_security_number, [1, 2, 2, 2, 3, 3, 2])] : []),
        candidate?.nationality ?? data.nationality ?? "",
        extra.tds_number,
        frDate(extra.tds_issued_at),
        frDate(extra.id_expiry_date),
    ]
    // A tab or line break inside a value would split it across cells or rows
    return cells.map(c => upper(c).replace(/[\t\r\n]+/g, " "))
}

const toDateInput = (v: unknown) => (v ?? "").toString().slice(0, 10)

export function CandidateExportLine({ candidate, canEdit, onSaved }: { candidate: any, canEdit: boolean, onSaved: () => void }) {
    const { t } = useLanguage()
    const { toast } = useToast()
    const [copied, setCopied] = useState(false)
    const [saving, setSaving] = useState(false)

    const initial = useMemo<ExportValues>(() => ({
        animator_name: (candidate?.animator_name ?? candidate?.data?.animator_name ?? "").toString(),
        start_date: toDateInput(candidate?.start_date),
        tds_number: (candidate?.data?.tds_number ?? "").toString(),
        tds_issued_at: toDateInput(candidate?.data?.tds_issued_at),
        id_expiry_date: toDateInput(candidate?.data?.id_expiry_date),
    }), [candidate])
    const [values, setValues] = useState<ExportValues>(initial)
    useEffect(() => setValues(initial), [initial])

    const dirty = (Object.keys(initial) as (keyof ExportValues)[]).some(k => initial[k] !== values[k])
    const cells = buildExportCells(candidate, values)
    const isVdi = candidate?.work_status === "vdi"
    const headers = [
        "NOM PRÉNOM", "ACTIF", "M/F", "AGENCE", "ANIMATEUR", "PRODUIT", "DATE D'ENTRÉE", "",
        "TEL", "ADRESSE MAIL", ...(isVdi ? ["N° DE SÉCU"] : []), "NATIONALITÉ", "N° DE TDS",
        "DATE D'OBTENTION", "FIN DE VALIDITÉ CNI",
    ]
    // Tab-separated: Excel / Sheets spread it over the cells of one row
    const tsv = cells.join("\t")

    const copy = async () => {
        try {
            // HTML table too: Excel keeps every value as text in its own cell
            const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            const html = `<table><tr>${cells.map(c => /^\d{2}\/\d{2}\/\d{4}$/.test(c) ? `<td>${esc(c)}</td>` : `<td style="mso-number-format:'\\@'">${esc(c)}</td>`).join("")}</tr></table>`
            if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
                await navigator.clipboard.write([new ClipboardItem({
                    "text/plain": new Blob([tsv], { type: "text/plain" }),
                    "text/html": new Blob([html], { type: "text/html" }),
                })])
            } else {
                await navigator.clipboard.writeText(tsv)
            }
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
            toast({ title: t("candidates.detail.export_line.copied") })
        } catch {
            toast({ title: t("candidates.detail.export_line.copy_failed"), variant: "destructive" })
        }
    }

    const save = async () => {
        setSaving(true)
        try {
            await candidatesApi.updateCandidate(candidate.id, {
                animator_name: values.animator_name || null,
                start_date: values.start_date || null,
                data: {
                    ...(candidate.data ?? {}),
                    tds_number: values.tds_number,
                    tds_issued_at: values.tds_issued_at,
                    id_expiry_date: values.id_expiry_date,
                },
            })
            toast({ title: t("candidates.detail.update_success") })
            onSaved()
        } catch (e: any) {
            toast({ title: t("candidates.detail.update_failed"), description: e?.response?.data?.message, variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const fields: { key: keyof ExportValues, type: "text" | "date" }[] = [
        { key: "animator_name", type: "text" },
        { key: "start_date", type: "date" },
        { key: "tds_number", type: "text" },
        { key: "tds_issued_at", type: "date" },
        { key: "id_expiry_date", type: "date" },
    ]

    return (
        <Card className="border-none shadow-sm ring-1 ring-slate-100 dark:ring-slate-800">
            <CardHeader className="pb-4">
                <CardTitle className="text-lg flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                    {t("candidates.detail.export_line.title")}
                </CardTitle>
                <CardDescription>{t("candidates.detail.export_line.subtitle")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex gap-2">
                    <Input
                        readOnly
                        value={tsv}
                        onFocus={e => e.currentTarget.select()}
                        aria-label={t("candidates.detail.export_line.title")}
                        className="font-mono text-xs"
                    />
                    <Button type="button" variant="outline" className="shrink-0" onClick={copy}>
                        {copied ? <Check className="w-4 h-4 mr-2 text-emerald-600" /> : <Copy className="w-4 h-4 mr-2" />}
                        {t("candidates.detail.export_line.copy")}
                    </Button>
                </div>
                <div className="overflow-x-auto rounded-md border">
                    <table className="text-[11px] whitespace-nowrap">
                        <thead className="bg-muted/50">
                            <tr>{headers.map((h, i) => <th key={i} className="px-2 py-1 text-left font-semibold text-muted-foreground border-r last:border-r-0">{h || "—"}</th>)}</tr>
                        </thead>
                        <tbody>
                            <tr>{cells.map((c, i) => <td key={i} className="px-2 py-1 font-medium border-r last:border-r-0 border-t">{c}</td>)}</tr>
                        </tbody>
                    </table>
                </div>
                <p className="text-[11px] text-muted-foreground">{t("candidates.detail.export_line.hint")}</p>

                {canEdit && (
                    <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {fields.map(f => (
                                <div key={f.key} className="space-y-1">
                                    <Label htmlFor={`export-${f.key}`} className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                                        {t(`candidates.detail.export_line.fields.${f.key}`)}
                                    </Label>
                                    <Input
                                        id={`export-${f.key}`}
                                        type={f.type}
                                        value={values[f.key]}
                                        onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                                        className="h-9"
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-end">
                            <Button size="sm" onClick={save} disabled={!dirty || saving}>
                                <Save className="w-3.5 h-3.5 mr-2" />
                                {saving ? t("candidates.detail.saving") : t("candidates.detail.save_changes")}
                            </Button>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
