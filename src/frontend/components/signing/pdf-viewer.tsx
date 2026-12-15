"use client"

import { useState, useMemo, useEffect, useRef, useCallback } from "react"
import { Document, Page, pdfjs } from "react-pdf"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react"
import { useLanguage } from "@/context/language-context"
import "react-pdf/dist/Page/AnnotationLayer.css"
import "react-pdf/dist/Page/TextLayer.css"

// PDF.js worker matching the version bundled with react-pdf
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

const MAX_PAGE_WIDTH = 820

interface PDFViewerProps {
    fileUrl: string
    /** Optional controlled page: when it changes, the viewer jumps to it. */
    page?: number
    onPageChange?: (page: number) => void
    onNumPagesChange?: (numPages: number) => void
    /** Fit the whole page in the viewer (width AND height) so no scrolling is needed. */
    fitPage?: boolean
    children?: React.ReactNode // Overlays (signature boxes, stamps…)
}

export function PDFViewer({ fileUrl, page, onPageChange, onNumPagesChange, fitPage = false, children }: PDFViewerProps) {
    const { t } = useLanguage()
    const [numPages, setNumPages] = useState<number>(0)
    const [pageNumber, setPageNumber] = useState<number>(1)
    const [scale, setScale] = useState<number>(1.0)
    const [containerSize, setContainerSize] = useState<{ width: number, height: number }>({ width: 0, height: 0 })
    // Height / width ratio of the current page (A4 portrait by default)
    const [pageRatio, setPageRatio] = useState<number>(Math.SQRT2)
    const containerRef = useRef<HTMLDivElement>(null)

    const fileConfig = useMemo(() => ({
        url: fileUrl,
        withCredentials: true,
    }), [fileUrl])

    // Fit the page to the available width (mobile friendly)
    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const observer = new ResizeObserver(([entry]) => setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const pageWidth = useMemo(() => {
        if (containerSize.width <= 0) return undefined
        const byWidth = Math.min(containerSize.width - 32, MAX_PAGE_WIDTH)
        if (!fitPage || containerSize.height <= 0) return byWidth
        return Math.max(200, Math.min(byWidth, (containerSize.height - 32) / pageRatio))
    }, [containerSize, fitPage, pageRatio])

    function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
        setNumPages(numPages)
        setPageNumber(1)
        onPageChange?.(1)
        onNumPagesChange?.(numPages)
    }

    const goTo = useCallback((target: number) => {
        if (target >= 1 && target <= numPages) {
            setPageNumber(target)
            onPageChange?.(target)
        }
    }, [numPages, onPageChange])

    const changePage = useCallback((offset: number) => goTo(pageNumber + offset), [goTo, pageNumber])

    useEffect(() => {
        if (page !== undefined && page !== pageNumber) goTo(page)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page])

    const zoomIn = () => setScale((prev) => Math.min(prev + 0.2, 2.0))
    const zoomOut = () => setScale((prev) => Math.max(prev - 0.2, 0.5))

    // External next-page trigger (e.g. "Read & approve" button)
    useEffect(() => {
        const handler = () => changePage(1)
        window.addEventListener("pdf-next-page", handler)
        return () => window.removeEventListener("pdf-next-page", handler)
    }, [changePage])

    return (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b bg-muted/40">
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => changePage(-1)}
                        disabled={pageNumber <= 1}
                        type="button"
                        aria-label={t("common.previous")}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-medium tabular-nums min-w-24 text-center">
                        {t("common.page_of").replace("{page}", String(pageNumber)).replace("{total}", String(numPages || "?"))}
                    </span>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => changePage(1)}
                        disabled={numPages === 0 || pageNumber >= numPages}
                        type="button"
                        aria-label={t("common.next")}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>

                <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={zoomOut} type="button" aria-label="Zoom -">
                        <ZoomOut className="h-4 w-4" />
                    </Button>
                    <span className="text-sm tabular-nums w-12 text-center">{Math.round(scale * 100)}%</span>
                    <Button variant="ghost" size="icon" onClick={zoomIn} type="button" aria-label="Zoom +">
                        <ZoomIn className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div ref={containerRef} className="flex-1 min-h-0 overflow-auto bg-muted/40 flex justify-center p-4">
                <div className="relative shadow-lg rounded-sm h-fit">
                    <Document
                        file={fileConfig as any}
                        onLoadSuccess={onDocumentLoadSuccess}
                        onLoadError={(error: Error) => console.error("PDF load error:", error)}
                        loading={<div className="p-4 bg-card text-muted-foreground rounded-md border">{t("common.loading_pdf")}</div>}
                        error={<div className="p-4 text-destructive bg-card rounded-md border">{t("common.pdf_load_failed")}</div>}
                    >
                        <div className="relative">
                            <Page
                                pageNumber={pageNumber}
                                width={pageWidth}
                                scale={scale}
                                renderTextLayer={true}
                                renderAnnotationLayer={true}
                                onLoadSuccess={(p) => {
                                    if (p.originalWidth > 0) setPageRatio(p.originalHeight / p.originalWidth)
                                }}
                            />
                            <div data-pdf-overlay className="absolute inset-0 overflow-hidden">
                                {children}
                            </div>
                        </div>
                    </Document>
                </div>
            </div>
        </div>
    )
}
