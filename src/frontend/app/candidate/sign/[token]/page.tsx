"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useParams } from "next/navigation"
import dynamic from "next/dynamic"
import { HandwrittenSignatureDialog, type HandwritingChoice } from "@/components/signing/handwritten-signature-dialog"
import { PublicPageControls } from "@/components/public-page-controls"
import { useLanguage } from "@/context/language-context"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Check, CheckCircle2, ChevronRight, FileText, Loader2, PenLine, MousePointerClick } from "lucide-react"
import axios from "@/lib/axios"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

const PDFViewer = dynamic(
    () => import("@/components/signing/pdf-viewer").then((mod) => mod.PDFViewer),
    { ssr: false }
)

type Placement = { x: number, y: number, page: number, width?: number, height?: number }

type SignatureSlot = {
    type: "drawn" | "typed" | "text",
    value: string,
    placeholder_name?: string,
    field_name?: string,
    label?: string | null,
    placement: Placement
}

// Overlays sit on the PDF page, which is always white: use fixed dark text for contrast
const OVERLAY_EMPTY = "border-2 border-dashed border-primary bg-primary/30 hover:bg-primary/45 text-neutral-900"
const OVERLAY_FILLED = "border-2 border-primary/70 bg-white/40 text-neutral-900"

export default function PublicSignContractPage() {
    const params = useParams()
    const token = params?.token as string
    const { toast } = useToast()
    const { t } = useLanguage()

    const [loading, setLoading] = useState(true)
    const [candidateName, setCandidateName] = useState("")
    const [contracts, setContracts] = useState<any[]>([])
    const [activeContractId, setActiveContractId] = useState<number | null>(null)
    const [pdfUrl, setPdfUrl] = useState<string | null>(null)

    const [currentPage, setCurrentPage] = useState(1)
    const [numPages, setNumPages] = useState(0)
    const [approvedPages, setApprovedPages] = useState<Set<number>>(new Set())
    const [signatures, setSignatures] = useState<SignatureSlot[]>([])

    const [showSignaturePad, setShowSignaturePad] = useState(false)
    // Last text + font chosen per mode: pre-fills the next signature / initials box
    const [lastChoice, setLastChoice] = useState<Partial<Record<"signature" | "initials", HandwritingChoice>>>({})
    const [signingSignatureIdx, setSigningSignatureIdx] = useState<number | null>(null)
    const handwritingMode: "signature" | "initials" =
        signingSignatureIdx !== null && signatures[signingSignatureIdx]?.field_name === "initials" ? "initials" : "signature"
    const [isSaving, setIsSaving] = useState(false)
    const [isFullySigned, setIsFullySigned] = useState(false)
    const [isCurrentSigned, setIsCurrentSigned] = useState(false)

    useEffect(() => {
        if (!token) return

        async function fetchData() {
            try {
                const res = await axios.get(`/api/public/candidate/${token}`)

                setCandidateName(res.data.candidate_name)
                setContracts(res.data.contracts)
                setIsFullySigned(res.data.is_fully_signed)

                if (res.data.contracts.length > 0) {
                    const active = res.data.contracts.find((c: any) => !c.candidate_signed)
                        || res.data.contracts[0]
                    setActiveContractId(active.id)
                    setIsCurrentSigned(active.candidate_signed)
                }
            } catch (error: any) {
                toast({
                    title: t("public_sign.toasts.error"),
                    description: error.response?.data?.message || t("public_sign.invalid_link"),
                    variant: "destructive"
                })
            } finally {
                setLoading(false)
            }
        }
        fetchData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, toast])

    // Reload PDF and candidate-facing boxes when the active contract changes
    useEffect(() => {
        if (!activeContractId || contracts.length === 0) return

        const current = contracts.find(c => c.id === activeContractId)
        if (!current) return

        setIsCurrentSigned(current.candidate_signed)
        setPdfUrl(`${axios.defaults.baseURL}/api/public/candidate/${token}/preview?contract_id=${activeContractId}`)
        setApprovedPages(new Set())
        setCurrentPage(1)
        setNumPages(0)

        if (current.candidate_signed) {
            setSignatures([])
            return
        }

        // Legacy "custom_text" boxes are candidate free-text zones too
        const fieldOf = (p: any) => p.placeholder === "custom_text" ? "text_input" : p.field_name
        const candidateBoxes = (current.placeholders || []).filter((p: any) =>
            p.position
            && p.source !== "static_signature"
            && ["signature", "initials", "text_input"].includes(fieldOf(p))
        )

        setSignatures(candidateBoxes.map((p: any) => ({
            type: fieldOf(p) === "text_input" ? "text" : "drawn",
            value: "",
            placeholder_name: p.placeholder,
            field_name: fieldOf(p),
            label: p.label,
            placement: { x: p.position.x, y: p.position.y, page: p.position.page, width: p.position.width, height: p.position.height }
        })))
    }, [activeContractId, contracts, token])

    const unfilled = useMemo(() => signatures.filter(s => !s.value.trim()), [signatures])
    const pagesWithEmptyBoxes = useMemo(() => new Set(unfilled.map(s => s.placement.page)), [unfilled])
    const allPagesApproved = numPages > 0 && approvedPages.size >= numPages
    const isDone = isFullySigned || isCurrentSigned
    const progress = numPages > 0 ? (approvedPages.size / numPages) * 100 : 0

    const goToNextEmptyBox = useCallback(() => {
        if (unfilled.length === 0) return
        const next = unfilled.find(s => s.placement.page >= currentPage) ?? unfilled[0]
        setCurrentPage(next.placement.page)
    }, [unfilled, currentPage])

    const handleReadAndApprove = useCallback(() => {
        const approved = new Set([...approvedPages, currentPage])
        setApprovedPages(approved)

        // Move on to the next page still to read
        for (let p = currentPage + 1; p <= numPages; p++) {
            if (!approved.has(p)) {
                setCurrentPage(p)
                return
            }
        }
        for (let p = 1; p < currentPage; p++) {
            if (!approved.has(p)) {
                setCurrentPage(p)
                return
            }
        }
    }, [approvedPages, currentPage, numPages])

    const handleSubmit = async () => {
        if (unfilled.length > 0) {
            toast({ title: t("public_sign.toasts.incomplete"), description: t("public_sign.fields_first"), variant: "destructive" })
            goToNextEmptyBox()
            return
        }

        setIsSaving(true)
        try {
            await axios.post(`/api/public/candidate/${token}/sign`, {
                signatures: signatures.map(s => ({
                    type: s.type === "typed" || s.type === "text" ? "text" : "image",
                    value: s.type === "text" ? s.value.trim() : s.value,
                    placement: s.placement,
                })),
                form_contract_id: activeContractId,
                ip_address: "candidate",
                user_agent: navigator.userAgent
            }, {
                headers: { "Accept": "application/json" }
            })

            toast({ title: t("public_sign.toasts.success"), description: t("public_sign.toasts.signed") })
            window.location.reload()
        } catch (error: any) {
            toast({ title: t("public_sign.toasts.error"), description: error.response?.data?.message || t("public_sign.toasts.sign_failed"), variant: "destructive" })
        } finally {
            setIsSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="text-center space-y-3">
                    <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
                    <p className="text-muted-foreground">{t("public_sign.loading")}</p>
                </div>
            </div>
        )
    }

    const steps = [
        { label: t("public_sign.step1"), done: allPagesApproved || isDone },
        { label: t("public_sign.step2"), done: allPagesApproved || isDone },
        { label: t("public_sign.step3"), done: (numPages > 0 && unfilled.length === 0) || isDone },
        { label: t("public_sign.step4"), done: isDone },
    ]
    const currentStep = steps.findIndex(s => !s.done)

    return (
        <div className="min-h-screen bg-background flex flex-col">
            {/* Header */}
            <header className="sticky top-0 z-20 border-b bg-card/80 backdrop-blur">
                <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="bg-primary/15 p-2 rounded-lg shrink-0">
                            <PenLine className="h-5 w-5 text-foreground" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-lg font-semibold leading-tight">{t("public_sign.title")}</h1>
                            {candidateName && (
                                <p className="text-sm text-muted-foreground truncate">
                                    {t("public_sign.hello").replace("{name}", candidateName)}
                                </p>
                            )}
                        </div>
                    </div>
                    <PublicPageControls className="shrink-0" />
                </div>
                {!isDone && numPages > 0 && (
                    <div className="w-full bg-muted h-1.5" aria-hidden>
                        <div className="bg-primary h-full transition-all duration-500 ease-in-out" style={{ width: `${progress}%` }} />
                    </div>
                )}
            </header>

            <main className="flex-1 w-full max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 lg:h-[calc(100vh-70px)]">
                {/* Sidebar */}
                <aside className="space-y-4 lg:overflow-y-auto order-2 lg:order-1">
                    {isDone && (
                        <Card className="p-5 border-primary/50 bg-primary/10 gap-2">
                            <p className="font-semibold flex items-center gap-2">
                                <CheckCircle2 className="h-5 w-5" />
                                {isFullySigned ? t("public_sign.all_signed") : t("public_sign.doc_signed")}
                            </p>
                            <p className="text-sm text-muted-foreground">
                                {isFullySigned ? t("public_sign.all_signed_desc") : t("public_sign.doc_signed_desc")}
                            </p>
                        </Card>
                    )}

                    {contracts.length > 1 && (
                        <Card className="p-4 gap-3">
                            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t("public_sign.documents")}</h2>
                            <div className="space-y-2">
                                {contracts.map(c => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        disabled={isSaving}
                                        onClick={() => setActiveContractId(c.id)}
                                        className={cn(
                                            "w-full p-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-2",
                                            activeContractId === c.id ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted"
                                        )}
                                    >
                                        <span className="flex items-center gap-2 text-sm font-medium min-w-0">
                                            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                                            <span className="truncate">{c.name}</span>
                                        </span>
                                        {c.candidate_signed
                                            ? <CheckCircle2 className="h-4 w-4 shrink-0" />
                                            : <span className="h-2 w-2 rounded-full bg-primary shrink-0" />}
                                    </button>
                                ))}
                            </div>
                        </Card>
                    )}

                    {!isDone && (
                        <Card className="p-4 gap-3">
                            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t("public_sign.how_to")}</h2>
                            <ol className="space-y-3">
                                {steps.map((step, i) => (
                                    <li key={i} className="flex items-start gap-3 text-sm">
                                        <span className={cn(
                                            "h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold",
                                            step.done
                                                ? "bg-primary text-primary-foreground"
                                                : i === currentStep
                                                    ? "ring-2 ring-primary text-foreground"
                                                    : "bg-muted text-muted-foreground"
                                        )}>
                                            {step.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                                        </span>
                                        <span className={cn("pt-0.5 leading-snug", i === currentStep ? "font-medium" : "text-muted-foreground")}>
                                            {step.label}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        </Card>
                    )}

                    {!isDone && numPages > 0 && (
                        <Card className="p-4 gap-3">
                            <div className="flex items-baseline justify-between gap-2">
                                <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t("public_sign.pages")}</h2>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                    {t("public_sign.progress").replace("{approved}", String(approvedPages.size)).replace("{total}", String(numPages))}
                                </span>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5">
                                {Array.from({ length: numPages }, (_, i) => i + 1).map(page => (
                                    <button
                                        key={page}
                                        type="button"
                                        onClick={() => setCurrentPage(page)}
                                        aria-current={page === currentPage ? "page" : undefined}
                                        className={cn(
                                            "relative h-9 rounded-md flex items-center justify-center text-sm font-semibold transition-colors",
                                            approvedPages.has(page)
                                                ? "bg-primary text-primary-foreground"
                                                : "bg-muted text-muted-foreground hover:bg-muted/70",
                                            page === currentPage && "ring-2 ring-offset-2 ring-offset-card ring-primary"
                                        )}
                                    >
                                        {approvedPages.has(page) ? <Check className="h-4 w-4" /> : page}
                                        {pagesWithEmptyBoxes.has(page) && (
                                            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-card" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </Card>
                    )}

                    <p className="text-center text-xs text-muted-foreground">{t("apply.secured_by")}</p>
                </aside>

                {/* Document */}
                <Card className="order-1 lg:order-2 p-0 gap-0 overflow-hidden flex flex-col min-h-[75vh] lg:min-h-0">
                    {!isDone && (
                        <p className="px-4 py-2.5 text-sm text-muted-foreground border-b">{t("public_sign.intro")}</p>
                    )}

                    <div className="flex-1 min-h-0">
                        {pdfUrl ? (
                            <PDFViewer
                                fileUrl={pdfUrl}
                                page={currentPage}
                                onPageChange={setCurrentPage}
                                onNumPagesChange={setNumPages}
                            >
                                {signatures.map((slot, idx) => {
                                    if (slot.placement?.page !== currentPage) return null

                                    const baseStyle: React.CSSProperties = {
                                        left: `${slot.placement.x}%`,
                                        top: `${slot.placement.y}%`,
                                        transform: "translate(-50%, -50%)",
                                    }

                                    if (slot.type === "text") {
                                        return (
                                            <div
                                                key={idx}
                                                className={cn("absolute z-10 rounded-sm flex", slot.value ? OVERLAY_FILLED : OVERLAY_EMPTY)}
                                                style={{
                                                    ...baseStyle,
                                                    width: `${slot.placement.width ?? 30}%`,
                                                    height: `${slot.placement.height ?? 4}%`,
                                                    minHeight: "32px",
                                                }}
                                            >
                                                <textarea
                                                    value={slot.value}
                                                    maxLength={2000}
                                                    placeholder={slot.label || t("public_sign.type_here")}
                                                    aria-label={slot.label || t("public_sign.type_here")}
                                                    onChange={e => {
                                                        const value = e.target.value
                                                        setSignatures(prev => prev.map((s, i) => i === idx ? { ...s, value } : s))
                                                    }}
                                                    className="w-full h-full resize-none overflow-y-auto bg-transparent px-2 py-1 text-sm leading-snug font-medium text-neutral-900 placeholder:text-neutral-700 outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                />
                                            </div>
                                        )
                                    }

                                    const isInitials = slot.field_name === "initials"
                                    const label = isInitials ? t("public_sign.initial_here") : t("public_sign.sign_here")

                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            className={cn("absolute z-10 rounded-md flex items-center justify-center p-1 transition-colors", slot.value ? OVERLAY_FILLED : OVERLAY_EMPTY)}
                                            style={{
                                                ...baseStyle,
                                                width: `${slot.placement.width ?? (isInitials ? 10 : 25)}%`,
                                                height: `${slot.placement.height ?? (isInitials ? 5 : 9)}%`,
                                                minWidth: isInitials ? "64px" : "120px",
                                                minHeight: "44px",
                                            }}
                                            onClick={() => {
                                                setSigningSignatureIdx(idx)
                                                setShowSignaturePad(true)
                                            }}
                                            aria-label={label}
                                            title={label}
                                        >
                                            {slot.value ? (
                                                <img src={slot.value} alt={t("public_sign.signature")} className="max-h-full max-w-full object-contain" />
                                            ) : (
                                                <span className="flex flex-col items-center gap-0.5 text-xs font-bold uppercase leading-tight">
                                                    <PenLine className="h-4 w-4" />
                                                    {label}
                                                </span>
                                            )}
                                        </button>
                                    )
                                })}
                            </PDFViewer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-muted-foreground p-8">
                                {t("public_sign.select_doc")}
                            </div>
                        )}
                    </div>

                    {/* Action bar */}
                    {!isDone && numPages > 0 && (
                        <div className="border-t bg-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-sm">
                                {signatures.length > 0 && (
                                    unfilled.length > 0 ? (
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <span className="font-medium">
                                                {t("public_sign.fields_left").replace("{count}", String(unfilled.length))}
                                            </span>
                                            <Button variant="link" className="h-auto p-0 gap-1 text-foreground underline" onClick={goToNextEmptyBox}>
                                                <MousePointerClick className="h-4 w-4" />
                                                {t("public_sign.next_field")}
                                            </Button>
                                        </div>
                                    ) : (
                                        <span className="flex items-center gap-2 text-muted-foreground">
                                            <CheckCircle2 className="h-4 w-4" />
                                            {t("public_sign.fields_done")}
                                        </span>
                                    )
                                )}
                            </div>

                            {allPagesApproved ? (
                                <Button onClick={handleSubmit} disabled={isSaving} className="h-12 text-base px-6 gap-2">
                                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                                    {isSaving ? t("public_sign.signing") : t("public_sign.sign_contract")}
                                </Button>
                            ) : approvedPages.has(currentPage) ? (
                                <Button variant="outline" onClick={handleReadAndApprove} className="h-12 text-base px-6 gap-2">
                                    <Check className="h-4 w-4" />
                                    {t("public_sign.approved")}
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            ) : (
                                <Button onClick={handleReadAndApprove} className="h-12 text-base px-6 gap-2">
                                    <Check className="h-4 w-4" />
                                    {t("public_sign.read_approve")}
                                </Button>
                            )}
                        </div>
                    )}
                </Card>
            </main>

            <HandwrittenSignatureDialog
                open={showSignaturePad}
                mode={handwritingMode}
                defaultText={candidateName}
                initialChoice={lastChoice[handwritingMode]}
                onOpenChange={(open) => {
                    if (!open) {
                        setShowSignaturePad(false)
                        setSigningSignatureIdx(null)
                    }
                }}
                onConfirm={(dataUrl, choice) => {
                    setLastChoice(prev => ({ ...prev, [handwritingMode]: choice }))
                    if (signingSignatureIdx !== null) {
                        const fieldName = signatures[signingSignatureIdx]?.field_name
                        // A signature is reused on every other empty signature box;
                        // initials are placed one box at a time
                        setSignatures(prev => prev.map((s, i) =>
                            i === signingSignatureIdx || (fieldName === "signature" && s.field_name === fieldName && !s.value)
                                ? { ...s, type: "drawn", value: dataUrl }
                                : s
                        ))
                    }
                    setShowSignaturePad(false)
                    setSigningSignatureIdx(null)
                }}
            />
        </div>
    )
}
