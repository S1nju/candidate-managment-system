"use client"

import React, { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { Document, Page, pdfjs } from "react-pdf"
import {
    ChevronLeft,
    ChevronRight,
    ZoomIn,
    ZoomOut,
    X,
    Save,
    Trash2,
    Copy,
    PenTool,
    Plus,
    Eye,
    Loader2,
    CalendarDays,
    TextCursorInput,
    MousePointer2,
    Magnet,
    Grid3x3,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import "react-pdf/dist/Page/AnnotationLayer.css"
import "react-pdf/dist/Page/TextLayer.css"
import useSWR from "swr"
import { fieldRole, ROLE_STYLES, type FieldRole } from "@/lib/field-roles"
import { useLanguage } from "@/context/language-context"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import axios from "@/lib/axios"
import { GRID_STEPS, SNAP_PX, snapAxis, snapOffsets } from "@/lib/layout-snap"

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

export const DEFAULT_CONTRACT_FONT_FAMILY = "helvetica"
export const DEFAULT_CONTRACT_FONT_SIZE = 12

// Browser approximations of the PDF fonts (PDF sizes are in pt).
export const FONT_PREVIEW_STACKS: Record<string, string> = {
    helvetica: "Helvetica, Arial, sans-serif",
    times: '"Times New Roman", Times, serif',
    courier: '"Courier New", Courier, monospace',
    dejavusans: '"DejaVu Sans", Verdana, sans-serif',
    dejavuserif: '"DejaVu Serif", Georgia, serif',
    dejavusanscondensed: '"DejaVu Sans Condensed", "Arial Narrow", sans-serif',
    dejavusansmono: '"DejaVu Sans Mono", Menlo, monospace',
    dejavuserifcondensed: '"DejaVu Serif Condensed", Georgia, serif',
    freesans: '"FreeSans", Arial, sans-serif',
    freeserif: '"FreeSerif", "Times New Roman", serif',
    freemono: '"FreeMono", "Courier New", monospace',
}

interface Position {
    x: number // Percentage 0-100
    y: number // Percentage 0-100
    width?: number // Percentage of page width (images / boxes)
    height?: number // Percentage of page height
    page: number
}

interface PlaceholderMapping {
    placeholder: string
    source: "form_field" | "candidate_data" | "didit_data" | "system" | "static_signature" | "concat"
    field_name: string
    field_names?: string[]
    separator?: string
    field_type?: "text" | "image" | "date" | "file"
    value?: string // Static values (e.g. signature URLs)
    position?: Position
    /** Initials repeated on every page: the copies share this id and move together. */
    repeat_group?: string
}

interface ContractLayoutEditorProps {
    fileUrl: string
    mappings: PlaceholderMapping[]
    formFields: any[]
    onSave: (mappings: PlaceholderMapping[]) => void
    onClose: () => void
    /** POST endpoint rendering the real PDF with the unsaved layout. */
    previewUrl?: string
    fontFamily?: string | null
    fontSize?: number | null
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const isInitialsField = (fieldName: string) => fieldName === "initials" || fieldName === "admin_initials"
const round2 = (v: number) => Math.round(v * 100) / 100

export function ContractLayoutEditor({ fileUrl, mappings, formFields = [], onSave, onClose, previewUrl, fontFamily, fontSize }: ContractLayoutEditorProps) {
    const { t, language } = useLanguage()
    const { toast } = useToast()
    const [numPages, setNumPages] = useState<number>(0)
    const [pageNumber, setPageNumber] = useState<number>(1)
    const [scale, setScale] = useState<number>(1.0)
    // Legacy "custom_text" boxes (never printed anything) become candidate free-text zones
    const [localMappings, setLocalMappings] = useState<PlaceholderMapping[]>(() => mappings.map((m, i) =>
        m.placeholder === "custom_text"
            ? { ...m, placeholder: `candidate_text_${Date.now().toString(36)}${i}`, source: "system", field_name: "text_input", field_type: "image", value: undefined }
            : m
    ))
    const [selected, setSelected] = useState<number | null>(null)
    const [previewSrc, setPreviewSrc] = useState<string | null>(null)
    const [previewOpen, setPreviewOpen] = useState(false)
    const [previewLoading, setPreviewLoading] = useState(false)
    const pageRef = useRef<HTMLDivElement>(null)
    const [snapEnabled, setSnapEnabled] = useState(true)
    const [gridStep, setGridStep] = useState<number | null>(null)
    const [guides, setGuides] = useState<{ x: number | null, y: number | null }>({ x: null, y: null })

    const fontStack = FONT_PREVIEW_STACKS[fontFamily || DEFAULT_CONTRACT_FONT_FAMILY] ?? FONT_PREVIEW_STACKS[DEFAULT_CONTRACT_FONT_FAMILY]
    // react-pdf renders 1pt as 1px at scale 1
    const textSizePx = (fontSize || DEFAULT_CONTRACT_FONT_SIZE) * scale

    const getFieldType = useCallback((m: PlaceholderMapping) => {
        if (m.field_type) return m.field_type
        if (m.source === "form_field") {
            const field = formFields.find(f => f.name === m.field_name)
            if (field?.type === "file" && (field.name.includes("photo") || field.name.includes("image"))) return "image"
            if (field?.type === "image") return "image"
        }
        return "text"
    }, [formFields])

    const fieldLabel = useCallback((name: string) => formFields.find(f => f.name === name)?.label || name, [formFields])

    /** Human label of a zone, also used as sample value in the server preview. */
    const sampleFor = useCallback((m: PlaceholderMapping): string => {
        switch (m.field_name) {
            case "signature": return t("forms.contracts.editor.candidate_signature")
            case "initials": return t("forms.contracts.editor.candidate_initials")
            case "admin_signature": return t("forms.contracts.editor.admin_signature")
            case "admin_initials": return t("forms.contracts.editor.admin_initials")
            case "text_input": return t("forms.contracts.candidate_text_field")
            case "static_signature": return t("forms.contracts.editor.company_signature")
            // Same DD-MM-YYYY format as the generated contract.
            case "date": return new Date().toLocaleDateString("fr-FR").replaceAll("/", "-")
        }
        if (m.source === "concat") return (m.field_names || []).map(fieldLabel).join(m.separator ?? " ")
        if (m.source === "form_field") return fieldLabel(m.field_name)
        return m.field_name || m.placeholder
    }, [t, language, fieldLabel])

    // Unique form placeholders for the sidebar list (system tools listed separately)
    const uniquePlaceholders = useMemo(() => {
        const unique = new Map<string, PlaceholderMapping>()
        localMappings.forEach(m => {
            if (m.source === "system" || m.source === "static_signature") return
            if (!unique.has(m.placeholder)) unique.set(m.placeholder, { ...m, field_type: getFieldType(m) })
        })
        return Array.from(unique.values())
    }, [localMappings, getFieldType])

    const placedCount = useCallback(
        (placeholder: string) => localMappings.filter(m => m.placeholder === placeholder && m.position).length,
        [localMappings]
    )

    // Copies of repeated initials follow the box being edited (same spot on every page)
    const updatePosition = useCallback((index: number, patch: Partial<Position>) => {
        setLocalMappings(prev => {
            const group = prev[index]?.repeat_group
            const { page: _page, ...shared } = patch
            return prev.map((m, i) => {
                if (!m.position) return m
                if (i === index) return { ...m, position: { ...m.position, ...patch } }
                if (group && m.repeat_group === group) return { ...m, position: { ...m.position, ...shared } }
                return m
            })
        })
    }, [])

    const removeInstance = useCallback((index: number) => {
        setLocalMappings(prev => {
            const target = prev[index]
            // Form placeholders keep one unplaced entry so they stay in the list
            const othersOfSame = prev.filter((m, i) => i !== index && m.placeholder === target.placeholder).length
            if (target.source !== "system" && target.source !== "static_signature" && othersOfSame === 0) {
                return prev.map((m, i) => i === index ? { ...m, position: undefined } : m)
            }
            return prev.filter((_, i) => i !== index)
        })
        setSelected(null)
    }, [])

    /** Remove every copy of a repeated initials box. */
    const removeGroup = (group: string) => {
        setLocalMappings(prev => prev.filter(m => m.repeat_group !== group))
        setSelected(null)
    }

    /** Put back the copies deleted by hand, at the position of the selected one. */
    const restoreGroup = (index: number) => {
        const source = localMappings[index]
        const group = source?.repeat_group
        if (!group || !source.position) return
        const covered = new Set(localMappings.filter(m => m.repeat_group === group && m.position).map(m => m.position!.page))
        const missing = Array.from({ length: numPages }, (_, i) => i + 1).filter(page => !covered.has(page))
        setLocalMappings(prev => [...prev, ...missing.map(page => ({
            ...source,
            placeholder: `${group}_p${page}_${Date.now().toString(36)}`,
            position: { ...source.position!, page },
        }))])
    }

    /** This page's box gets its own position; the others keep moving together. */
    const detachFromGroup = (index: number) => {
        setLocalMappings(prev => prev.map((m, i) => i === index ? { ...m, repeat_group: undefined } : m))
    }

    const addInstance = (template: PlaceholderMapping) => {
        const type = getFieldType(template)
        const isInitials = template.field_name === "initials" || template.field_name === "admin_initials"
        const isTextZone = template.field_name === "text_input"
        const defaultSize = type === "image"
            ? (isTextZone ? { width: 40, height: 10 } : { width: isInitials ? 10 : 20, height: isInitials ? 5 : 8 })
            : {}
        const position = { x: type === "image" ? 50 : 40, y: 50, page: pageNumber, ...defaultSize }

        // Initials: one box per page, placed once and repeated automatically
        if (isInitials && numPages > 1) {
            const group = template.placeholder
            const copies = Array.from({ length: numPages }, (_, i) => ({
                ...template,
                placeholder: `${group}_p${i + 1}`,
                field_type: type,
                repeat_group: group,
                position: { ...position, page: i + 1 },
            }))
            setLocalMappings(prev => [...prev, ...copies])
            setSelected(localMappings.length + pageNumber - 1)
            toast({ title: t("forms.contracts.editor.initials_repeated").replace("{count}", String(numPages)) })
            return
        }

        // Reuse an unplaced entry of the same placeholder if there is one
        const freeIdx = localMappings.findIndex(m => m.placeholder === template.placeholder && !m.position)
        if (freeIdx >= 0) {
            setLocalMappings(prev => prev.map((m, i) => i === freeIdx ? { ...m, field_type: type, position } : m))
            setSelected(freeIdx)
        } else {
            setLocalMappings(prev => [...prev, { ...template, field_type: type, position }])
            setSelected(localMappings.length)
        }
    }

    const newId = () => Date.now().toString(36)

    // Keyboard: arrows nudge (Shift = bigger step), Delete removes, Escape deselects
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (selected === null || previewOpen) return
            const target = e.target as HTMLElement
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return
            const pos = localMappings[selected]?.position
            if (!pos) return

            const step = e.shiftKey ? 2 : 0.25
            const moves: Record<string, [number, number]> = {
                ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
            }
            if (moves[e.key]) {
                e.preventDefault()
                const [dx, dy] = moves[e.key]
                updatePosition(selected, { x: round2(clamp(pos.x + dx, 0, 100)), y: round2(clamp(pos.y + dy, 0, 100)) })
            } else if (e.key === "Delete" || e.key === "Backspace") {
                e.preventDefault()
                removeInstance(selected)
            } else if (e.key === "Escape") {
                setSelected(null)
            }
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [selected, localMappings, previewOpen, updatePosition, removeInstance])

    const startDrag = (e: React.PointerEvent, index: number, mode: "move" | "resize") => {
        e.preventDefault()
        e.stopPropagation()
        setSelected(index)
        const rect = pageRef.current?.getBoundingClientRect()
        const pos = localMappings[index]?.position
        if (!rect || !pos) return

        const startX = e.clientX
        const startY = e.clientY
        const init = { ...pos }
        const isImage = getFieldType(localMappings[index]) === "image"
        const { xs: ownXs, ys: ownYs } = snapOffsets(init, isImage)

        // Lines of the other elements on this page + the page middle
        const targetsX: number[] = [50]
        const targetsY: number[] = [50]
        localMappings.forEach((m, i) => {
            if (i === index || !m.position || m.position.page !== pos.page) return
            const { xs, ys } = snapOffsets(m.position, getFieldType(m) === "image")
            xs.forEach(o => targetsX.push(m.position!.x + o))
            ys.forEach(o => targetsY.push(m.position!.y + o))
        })
        const thresholdX = (SNAP_PX / rect.width) * 100
        const thresholdY = (SNAP_PX / rect.height) * 100

        const onMove = (ev: PointerEvent) => {
            const dx = ((ev.clientX - startX) / rect.width) * 100
            const dy = ((ev.clientY - startY) / rect.height) * 100
            if (mode === "move") {
                let x = init.x + dx
                let y = init.y + dy
                let guideX: number | null = null
                let guideY: number | null = null
                // Alt (Option) held = free move
                if (snapEnabled && !ev.altKey) {
                    const sx = snapAxis(x, ownXs, targetsX, thresholdX)
                    const sy = snapAxis(y, ownYs, targetsY, thresholdY)
                    if (sx) { x = sx.anchor; guideX = sx.guide }
                    else if (gridStep) x = Math.round(x / gridStep) * gridStep
                    if (sy) { y = sy.anchor; guideY = sy.guide }
                    else if (gridStep) y = Math.round(y / gridStep) * gridStep
                }
                setGuides({ x: guideX, y: guideY })
                updatePosition(index, { x: round2(clamp(x, 0, 100)), y: round2(clamp(y, 0, 100)) })
            } else {
                // Box is centered on (x, y): grow both sides
                updatePosition(index, {
                    width: round2(clamp((init.width || 20) + dx * 2, 3, 100)),
                    height: round2(clamp((init.height || 8) + dy * 2, 2, 100)),
                })
            }
        }
        const onUp = () => {
            setGuides({ x: null, y: null })
            document.removeEventListener("pointermove", onMove)
            document.removeEventListener("pointerup", onUp)
        }
        document.addEventListener("pointermove", onMove)
        document.addEventListener("pointerup", onUp)
    }

    const fileConfig = useMemo(() => ({ url: fileUrl, withCredentials: true }), [fileUrl])

    const { data: signaturesData } = useSWR("/api/signatures", (url) => axios.get(url).then(res => res.data))
    const savedSignatures = signaturesData?.data || []

    const closePreview = (open: boolean) => {
        setPreviewOpen(open)
        if (!open && previewSrc) {
            URL.revokeObjectURL(previewSrc)
            setPreviewSrc(null)
        }
    }

    const openPreview = async () => {
        if (!previewUrl) return
        setPreviewOpen(true)
        setPreviewLoading(true)
        try {
            const samples: Record<string, string> = {}
            localMappings.forEach(m => { samples[m.placeholder] = sampleFor(m).slice(0, 255) })
            const res = await axios.post(previewUrl, { placeholders: localMappings, samples }, { responseType: "blob" })
            setPreviewSrc(URL.createObjectURL(new Blob([res.data], { type: "application/pdf" })))
        } catch {
            setPreviewOpen(false)
            toast({ title: t("forms.contracts.editor.preview_failed"), variant: "destructive" })
        } finally {
            setPreviewLoading(false)
        }
    }

    const selectedMapping = selected !== null ? localMappings[selected] : null
    const selectedIsImage = selectedMapping ? getFieldType(selectedMapping) === "image" : false

    const tools: { key: string, label: string, icon: React.ReactNode, make: () => PlaceholderMapping }[] = [
        { key: "signature", label: t("forms.contracts.editor.candidate_signature"), icon: <PenTool className="h-4 w-4" />, make: () => ({ placeholder: `signature_${newId()}`, source: "system", field_name: "signature", field_type: "image" }) },
        { key: "initials", label: t("forms.contracts.editor.candidate_initials"), icon: <PenTool className="h-4 w-4" />, make: () => ({ placeholder: `initials_${newId()}`, source: "system", field_name: "initials", field_type: "image" }) },
        // Box the candidate types into while signing; nothing is stamped at generation
        { key: "text_input", label: t("forms.contracts.candidate_text_field"), icon: <TextCursorInput className="h-4 w-4" />, make: () => ({ placeholder: `candidate_text_${newId()}`, source: "system", field_name: "text_input", field_type: "image" }) },
        { key: "admin_signature", label: t("forms.contracts.editor.admin_signature"), icon: <PenTool className="h-4 w-4" />, make: () => ({ placeholder: `admin_signature_${newId()}`, source: "system", field_name: "admin_signature", field_type: "image" }) },
        { key: "admin_initials", label: t("forms.contracts.editor.admin_initials"), icon: <PenTool className="h-4 w-4" />, make: () => ({ placeholder: `admin_initials_${newId()}`, source: "system", field_name: "admin_initials", field_type: "image" }) },
        { key: "date", label: t("forms.contracts.editor.system_date"), icon: <CalendarDays className="h-4 w-4" />, make: () => ({ placeholder: "date", source: "system", field_name: "date", field_type: "date" }) },
    ]

    const sectionTitle = "text-xs font-semibold uppercase tracking-wider text-muted-foreground"
    const listItem = "w-full p-2.5 rounded-lg border bg-card flex items-center justify-between gap-2 text-left hover:border-primary hover:bg-primary/5 transition-colors"

    return (
        <div className="fixed inset-0 z-50 bg-background flex flex-col">
            {/* Header */}
            <div className="border-b px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-card">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("common.close")}>
                        <X className="h-5 w-5" />
                    </Button>
                    <h2 className="text-lg font-semibold">{t("forms.contracts.editor.title")}</h2>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 border rounded-md px-1 bg-muted/40">
                        <Button variant="ghost" size="icon" onClick={() => setPageNumber(p => Math.max(1, p - 1))} disabled={pageNumber <= 1} aria-label={t("common.previous")}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-sm font-medium tabular-nums min-w-24 text-center">
                            {t("common.page_of").replace("{page}", String(pageNumber)).replace("{total}", String(numPages || "?"))}
                        </span>
                        <Button variant="ghost" size="icon" onClick={() => setPageNumber(p => Math.min(numPages, p + 1))} disabled={pageNumber >= numPages} aria-label={t("common.next")}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                    <div className="flex items-center gap-1 border rounded-md px-1 bg-muted/40">
                        <Button variant="ghost" size="icon" onClick={() => setScale(s => Math.max(0.5, round2(s - 0.1)))} aria-label="Zoom -">
                            <ZoomOut className="h-4 w-4" />
                        </Button>
                        <span className="text-xs w-12 text-center font-medium tabular-nums">{Math.round(scale * 100)}%</span>
                        <Button variant="ghost" size="icon" onClick={() => setScale(s => Math.min(2, round2(s + 0.1)))} aria-label="Zoom +">
                            <ZoomIn className="h-4 w-4" />
                        </Button>
                    </div>
                    <div className="flex items-center gap-1 border rounded-md px-1 bg-muted/40">
                        <Button
                            variant={snapEnabled ? "secondary" : "ghost"}
                            size="sm"
                            className="gap-1.5"
                            aria-pressed={snapEnabled}
                            onClick={() => setSnapEnabled(v => !v)}
                            title={t("forms.contracts.editor.snap_hint")}
                        >
                            <Magnet className="h-4 w-4" />
                            <span className="hidden xl:inline">{t("forms.contracts.editor.snap")}</span>
                        </Button>
                        <Button
                            variant={gridStep ? "secondary" : "ghost"}
                            size="sm"
                            className="gap-1.5 tabular-nums"
                            aria-pressed={gridStep !== null}
                            disabled={!snapEnabled}
                            onClick={() => setGridStep(g => {
                                // off → 1 % → 2.5 % → 5 % → off
                                const i = g === null ? -1 : GRID_STEPS.indexOf(g as typeof GRID_STEPS[number])
                                return i + 1 < GRID_STEPS.length ? GRID_STEPS[i + 1] : null
                            })}
                            title={t("forms.contracts.editor.grid_hint")}
                        >
                            <Grid3x3 className="h-4 w-4" />
                            {gridStep ? `${String(gridStep).replace(".", language === "fr" ? "," : ".")} %` : <span className="hidden xl:inline">{t("forms.contracts.editor.grid")}</span>}
                        </Button>
                    </div>
                    {previewUrl && (
                        <Button variant="outline" onClick={openPreview} disabled={previewLoading} className="gap-2">
                            {previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                            {t("forms.contracts.editor.preview")}
                        </Button>
                    )}
                    <Button onClick={() => onSave(localMappings)} className="gap-2">
                        <Save className="h-4 w-4" />
                        {t("forms.contracts.editor.save")}
                    </Button>
                </div>
            </div>

            <div className="flex-1 flex overflow-hidden">
                {/* Sidebar */}
                <div className="w-80 border-r bg-muted/20 flex flex-col">
                    {/* Selected element inspector */}
                    <div className="p-4 border-b bg-card space-y-3">
                        <h3 className={sectionTitle}>{t("forms.contracts.editor.selection")}</h3>
                        {selectedMapping?.position ? (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-medium truncate" title={selectedMapping.placeholder}>{sampleFor(selectedMapping)}</span>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeInstance(selected!)} aria-label={t("forms.contracts.editor.remove")}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {(selectedIsImage ? ["x", "y", "width", "height"] as const : ["x", "y"] as const).map(key => (
                                        <div key={key} className="space-y-1">
                                            <Label htmlFor={`pos-${key}`} className="text-[11px] text-muted-foreground">{t(`forms.contracts.editor.${key}`)}</Label>
                                            <Input
                                                id={`pos-${key}`}
                                                type="number"
                                                step={0.25}
                                                min={0}
                                                max={100}
                                                className="h-8"
                                                value={selectedMapping.position![key] ?? ""}
                                                onChange={e => {
                                                    const v = Number(e.target.value)
                                                    if (!Number.isNaN(v)) updatePosition(selected!, { [key]: clamp(v, 0, 100) })
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    {t("forms.contracts.editor.page_label").replace("{page}", String(selectedMapping.position.page))}
                                </p>
                                {selectedMapping.repeat_group ? (() => {
                                    const group = selectedMapping.repeat_group
                                    const copies = localMappings.filter(m => m.repeat_group === group && m.position).length
                                    return (
                                        <div className="space-y-2 rounded-md border bg-muted/40 p-2.5">
                                            <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                                                <Copy className="h-3.5 w-3.5 shrink-0 mt-px" />
                                                {t("forms.contracts.editor.initials_repeat_info")
                                                    .replace("{count}", String(copies))
                                                    .replace("{total}", String(numPages || copies))}
                                            </p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {numPages > copies && (
                                                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => restoreGroup(selected!)}>
                                                        {t("forms.contracts.editor.initials_restore")}
                                                    </Button>
                                                )}
                                                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => detachFromGroup(selected!)}>
                                                    {t("forms.contracts.editor.initials_detach")}
                                                </Button>
                                                <Button variant="outline" size="sm" className="h-7 text-xs text-destructive hover:text-destructive" onClick={() => removeGroup(group)}>
                                                    {t("forms.contracts.editor.initials_remove_all")}
                                                </Button>
                                            </div>
                                        </div>
                                    )
                                })() : null}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground flex gap-2">
                                <MousePointer2 className="h-4 w-4 shrink-0" />
                                {t("forms.contracts.editor.selection_hint")}
                            </p>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-6">
                        <section className="space-y-2">
                            <h3 className={sectionTitle}>{t("forms.contracts.editor.tools")}</h3>
                            {tools.map(tool => (
                                <button key={tool.key} type="button" className={listItem} onClick={() => addInstance(tool.make())}>
                                    <span className="flex items-center gap-2 text-sm font-medium">
                                        <span className={ROLE_STYLES[fieldRole(tool.make().field_name, "system")].icon}>{tool.icon}</span>
                                        {tool.label}
                                    </span>
                                    <Plus className="h-4 w-4 text-muted-foreground" />
                                </button>
                            ))}
                        </section>

                        {savedSignatures.length > 0 && (
                            <section className="space-y-2">
                                <h3 className={sectionTitle}>{t("forms.contracts.editor.company_signatures")}</h3>
                                <div className="grid grid-cols-2 gap-2">
                                    {savedSignatures.map((sig: any) => (
                                        <button
                                            key={sig.id}
                                            type="button"
                                            className="border rounded-lg p-2 bg-white hover:border-primary transition-colors"
                                            onClick={() => addInstance({
                                                placeholder: `static_sig_${sig.id}`,
                                                source: "static_signature",
                                                field_name: "static_signature",
                                                field_type: "image",
                                                value: sig.value,
                                            })}
                                            title={t("forms.contracts.editor.static_hint")}
                                        >
                                            <div className="h-12 flex items-center justify-center overflow-hidden">
                                                <img src={sig.value} alt={t("forms.contracts.editor.company_signature")} className="max-h-full max-w-full object-contain" />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}

                        <section className="space-y-2">
                            <h3 className={sectionTitle}>{t("forms.contracts.editor.form_fields")}</h3>
                            <p className="text-xs text-muted-foreground">{t("forms.contracts.editor.form_fields_hint")}</p>
                            {uniquePlaceholders.map(m => {
                                const count = placedCount(m.placeholder)
                                return (
                                    <button
                                        key={m.placeholder}
                                        type="button"
                                        className={cn(listItem, count > 0 && "border-primary/50 bg-primary/5")}
                                        onClick={() => addInstance(m)}
                                    >
                                        <span className="flex flex-col min-w-0">
                                            <span className="text-sm font-medium truncate">{sampleFor(m)}</span>
                                            <span className="text-[11px] text-muted-foreground truncate font-mono">{`{{${m.placeholder}}}`}</span>
                                        </span>
                                        <span className="flex items-center gap-1.5 shrink-0">
                                            {count > 0 && (
                                                <span className="text-[11px] font-semibold rounded-full bg-primary text-primary-foreground px-1.5 tabular-nums">{count}</span>
                                            )}
                                            <Plus className="h-4 w-4 text-muted-foreground" />
                                        </span>
                                    </button>
                                )
                            })}
                        </section>
                    </div>
                </div>

                {/* PDF canvas */}
                <div className="flex-1 bg-muted/50 overflow-auto p-8 flex flex-col items-center" onPointerDown={() => setSelected(null)}>
                    <p className="text-xs text-muted-foreground mb-2">{t("forms.contracts.editor.canvas_hint")}</p>
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mb-3 text-xs text-muted-foreground" onPointerDown={e => e.stopPropagation()}>
                        {(["candidate", "admin", "auto"] as FieldRole[]).map(role => (
                            <span key={role} className="flex items-center gap-1.5">
                                <span className={cn("h-2.5 w-2.5 rounded-sm", ROLE_STYLES[role].solid)} />
                                {t(`forms.contracts.editor.legend.${role}`)}
                            </span>
                        ))}
                    </div>
                    <div className="relative shadow-xl bg-white">
                        <Document
                            file={fileConfig as any}
                            onLoadSuccess={({ numPages }) => setNumPages(numPages)}
                            onLoadError={(error) => console.error("PDF Load Error:", error)}
                            loading={<div className="p-20 text-muted-foreground">{t("forms.contracts.editor.loading_template")}</div>}
                        >
                            <div className="relative" ref={pageRef}>
                                <Page pageNumber={pageNumber} scale={scale} renderAnnotationLayer={false} renderTextLayer={false} />
                                {snapEnabled && gridStep && (
                                    <div
                                        aria-hidden
                                        className="absolute inset-0 z-[5] pointer-events-none"
                                        style={{
                                            backgroundImage: "linear-gradient(to right, rgba(37,99,235,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.12) 1px, transparent 1px)",
                                            backgroundSize: `${gridStep}% ${gridStep}%`,
                                        }}
                                    />
                                )}
                                {guides.x !== null && (
                                    <div aria-hidden className="absolute top-0 bottom-0 z-20 w-px bg-fuchsia-500 pointer-events-none" style={{ left: `${guides.x}%` }} />
                                )}
                                {guides.y !== null && (
                                    <div aria-hidden className="absolute left-0 right-0 z-20 h-px bg-fuchsia-500 pointer-events-none" style={{ top: `${guides.y}%` }} />
                                )}
                                <div className="absolute inset-0 z-10">
                                    {localMappings.map((m, idx) => {
                                        if (m.position?.page !== pageNumber) return null
                                        const isImage = getFieldType(m) === "image"
                                        const isSelected = selected === idx
                                        const label = sampleFor(m)
                                        const roleStyle = ROLE_STYLES[fieldRole(m.field_name, m.source)]

                                        if (isImage) {
                                            return (
                                                <div
                                                    key={`${m.placeholder}-${idx}`}
                                                    role="button"
                                                    tabIndex={0}
                                                    aria-label={label}
                                                    className={cn(
                                                        "absolute cursor-move touch-none select-none flex items-center justify-center rounded-sm",
                                                        m.source === "static_signature" ? "border border-dashed border-orange-500/60" : cn("border-2 border-dashed", roleStyle.box),
                                                        isSelected && cn("ring-2 ring-offset-1 border-solid", m.source === "static_signature" ? ROLE_STYLES.admin.ring : roleStyle.ring)
                                                    )}
                                                    style={{
                                                        left: `${m.position.x}%`,
                                                        top: `${m.position.y}%`,
                                                        width: `${m.position.width || 20}%`,
                                                        height: `${m.position.height || 8}%`,
                                                        transform: "translate(-50%, -50%)",
                                                    }}
                                                    onPointerDown={(e) => startDrag(e, idx, "move")}
                                                >
                                                    {m.source === "static_signature" && m.value ? (
                                                        <img src={m.value} alt={label} className="max-h-full max-w-full object-contain pointer-events-none" draggable={false} />
                                                    ) : (
                                                        <span className="text-[11px] font-bold truncate px-1">{label}</span>
                                                    )}
                                                    {isSelected && (
                                                        <span
                                                            className={cn("absolute -bottom-1.5 -right-1.5 h-3 w-3 rounded-sm border border-white cursor-se-resize", m.source === "static_signature" ? ROLE_STYLES.admin.solid : roleStyle.solid)}
                                                            onPointerDown={(e) => startDrag(e, idx, "resize")}
                                                        />
                                                    )}
                                                </div>
                                            )
                                        }

                                        // Text: (x, y) = left edge / vertical middle, same anchor as the PDF generator
                                        return (
                                            <div
                                                key={`${m.placeholder}-${idx}`}
                                                role="button"
                                                tabIndex={0}
                                                aria-label={label}
                                                className={cn(
                                                    "absolute cursor-move touch-none select-none whitespace-nowrap font-bold text-black leading-none rounded-[2px]",
                                                    isSelected ? roleStyle.textSelected : roleStyle.text
                                                )}
                                                style={{
                                                    left: `${m.position.x}%`,
                                                    top: `${m.position.y}%`,
                                                    transform: "translate(0, -50%)",
                                                    fontFamily: fontStack,
                                                    fontSize: `${textSizePx}px`,
                                                }}
                                                onPointerDown={(e) => startDrag(e, idx, "move")}
                                                title={`{{${m.placeholder}}}`}
                                            >
                                                {label}
                                                {/* Anchor point */}
                                                <span className={cn("absolute -left-1 top-1/2 -translate-y-1/2 h-2 w-2 rounded-full", roleStyle.solid)} />
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </Document>
                    </div>
                </div>
            </div>

            <Dialog open={previewOpen} onOpenChange={closePreview}>
                <DialogContent className="sm:max-w-5xl h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle>{t("forms.contracts.editor.preview_title")}</DialogTitle>
                        <DialogDescription>{t("forms.contracts.editor.preview_desc")}</DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 min-h-0 rounded-md border bg-muted/40 overflow-hidden">
                        {previewLoading || !previewSrc ? (
                            <div className="h-full flex items-center justify-center gap-2 text-muted-foreground">
                                <Loader2 className="h-5 w-5 animate-spin" />
                                {t("forms.contracts.editor.preview_loading")}
                            </div>
                        ) : (
                            <iframe src={previewSrc} title={t("forms.contracts.editor.preview_title")} className="w-full h-full" />
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
