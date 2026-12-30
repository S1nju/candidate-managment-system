"use client"

import { useEffect, useState } from "react"
import axios from "@/lib/axios"
import { candidatesApi } from "@/services/api/candidates.api"
import { useLanguage } from "@/context/language-context"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ChevronLeft, ChevronRight, Download, Eye, FileCheck, FileText, Loader2 } from "lucide-react"
import Lightbox from "yet-another-react-lightbox"
import Zoom from "yet-another-react-lightbox/plugins/zoom"
import Fullscreen from "yet-another-react-lightbox/plugins/fullscreen"
import Rotate from "yet-another-react-lightbox/plugins/rotate"
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails"
import "yet-another-react-lightbox/styles.css"
import "yet-another-react-lightbox/plugins/thumbnails.css"

export type Attachment = { key: string; path: string; name?: string; type?: string; label: string }

/** Formats every browser can show inline; HEIC (iPhone) only renders in Safari. */
const PREVIEWABLE_IMAGES = ["image/jpeg", "image/png", "image/webp", "image/gif"]

const isImage = (file: Attachment) => PREVIEWABLE_IMAGES.includes(file.type ?? "")
/** iPhone photos: shown after conversion to JPEG in the browser. */
const isHeic = (file: Attachment) =>
  ["image/heic", "image/heif"].includes(file.type ?? "") || /\.hei[cf]$/i.test(file.name ?? file.path)
const isPdf = (file: Attachment) =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name ?? file.path)

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "RIB complet" + "scan.PDF" -> "RIB complet.pdf". */
function downloadName(file: Attachment) {
  const extension = (file.name ?? file.path).split(".").pop()
  return extension ? `${file.label}.${extension.toLowerCase()}` : file.label
}

export function CandidateAttachments({
  candidateId,
  candidateName,
  files,
}: {
  candidateId: number | string
  candidateName: string
  files: Attachment[]
}) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const [downloadingAll, setDownloadingAll] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(-1)
  const [heicUrls, setHeicUrls] = useState<Record<string, string>>({})

  const fileUrl = (file: Attachment) =>
    `${axios.defaults.baseURL}/api/candidates/${candidateId}/files?path=${encodeURIComponent(file.path)}`

  // Chrome/Firefox can't show HEIC: convert each one once (converter loaded on demand).
  const heicKey = files.filter(isHeic).map((f) => f.path).join("|")
  useEffect(() => {
    const heicFiles = files.filter(isHeic)
    if (heicFiles.length === 0) return
    let cancelled = false
    const created: string[] = []
    ;(async () => {
      const { heicTo } = await import("heic-to/next")
      for (const file of heicFiles) {
        try {
          const blob = await candidatesApi.downloadFile(candidateId, file.path)
          const jpeg = await heicTo({ blob, type: "image/jpeg", quality: 0.9 })
          if (cancelled) return
          const url = URL.createObjectURL(jpeg)
          created.push(url)
          setHeicUrls((prev) => ({ ...prev, [file.path]: url }))
        } catch {
          // Stays a file to download.
        }
      }
    })()
    return () => {
      cancelled = true
      created.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateId, heicKey])

  const imageSrc = (file: Attachment): string | null =>
    isImage(file) ? fileUrl(file) : isHeic(file) ? heicUrls[file.path] ?? null : null

  // Pictures open in the image viewer (zoom, rotate, full screen); other files in the dialog.
  const imageFiles = files.filter((file) => imageSrc(file) !== null)
  const openPreview = (file: Attachment) => {
    const imageIndex = imageFiles.indexOf(file)
    if (imageIndex >= 0) setLightboxIndex(imageIndex)
    else setPreviewIndex(files.indexOf(file))
  }

  const downloadOne = async (file: Attachment) => {
    try {
      saveBlob(await candidatesApi.downloadFile(candidateId, file.path), downloadName(file))
    } catch {
      toast({ title: t("candidates.detail.download_failed"), variant: "destructive" })
    }
  }

  const downloadAll = async () => {
    setDownloadingAll(true)
    try {
      saveBlob(await candidatesApi.downloadAllFiles(candidateId), `Documents - ${candidateName}.zip`)
    } catch {
      toast({ title: t("candidates.detail.download_failed"), variant: "destructive" })
    } finally {
      setDownloadingAll(false)
    }
  }

  return (
    <Card className="gap-0 py-0 border-none shadow-sm ring-1 ring-slate-100 dark:ring-slate-800 overflow-hidden">
      <CardHeader className="py-4 [.border-b]:pb-4 bg-slate-50/50 dark:bg-slate-900/50 border-b dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <CardTitle className="text-lg leading-tight flex items-center gap-2">
            <FileCheck className="w-5 h-5 shrink-0 text-purple-500" />
            {t("candidates.detail.attachments")}
          </CardTitle>
          {files.length > 0 && (
            <Button size="sm" variant="outline" className="shrink-0" onClick={downloadAll} disabled={downloadingAll}>
              {downloadingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {t("candidates.detail.download_all")}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {files.length > 0 ? (
          <div className="flex flex-col">
            {files.map((file) => (
              <div key={file.key} className="p-4 border-b last:border-b-0 dark:border-slate-800 group">
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                    {file.label}
                  </Label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openPreview(file)}
                      aria-label={t("candidates.detail.preview")}
                      className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-blue-600 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadOne(file)}
                      aria-label={t("candidates.detail.download")}
                      className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-blue-600 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openPreview(file)}
                  className="relative w-full aspect-video rounded-lg border bg-muted overflow-hidden flex items-center justify-center cursor-zoom-in"
                >
                  {imageSrc(file) ? (
                    <img src={imageSrc(file)!} alt={file.label} className="w-full h-full object-cover" />
                  ) : isHeic(file) && !(file.path in heicUrls) ? (
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <FileText className="w-10 h-10 opacity-50" />
                      <p className="text-[10px] font-medium max-w-[150px] truncate">{file.name}</p>
                    </div>
                  )}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-20 text-center text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>{t("candidates.detail.no_attachments")}</p>
          </div>
        )}
      </CardContent>

      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex}
        close={() => setLightboxIndex(-1)}
        on={{ view: ({ index }) => setLightboxIndex(index) }}
        slides={imageFiles.map((file) => ({
          src: imageSrc(file)!,
          alt: file.label,
          title: file.label,
        }))}
        plugins={[Zoom, Rotate, Fullscreen, ...(imageFiles.length > 1 ? [Thumbnails] : [])]}
        zoom={{ maxZoomPixelRatio: 4, scrollToZoom: true }}
        // Finite: no looping, so thumbnails are not repeated.
        carousel={{ finite: true }}
        render={{
          ...(imageFiles.length <= 1 && { buttonPrev: () => null, buttonNext: () => null }),
          slideHeader: () =>
            imageFiles[lightboxIndex] ? (
              <div className="absolute left-4 top-4 z-10 max-w-[50%] truncate text-sm font-medium text-white/90 drop-shadow">
                {imageFiles[lightboxIndex].label}
                {imageFiles.length > 1 && (
                  <span className="ml-2 text-white/60">
                    {lightboxIndex + 1} / {imageFiles.length}
                  </span>
                )}
              </div>
            ) : null,
        }}
        toolbar={{
          buttons: [
            <button
              key="download"
              type="button"
              className="yarl__button"
              aria-label={t("candidates.detail.download")}
              title={t("candidates.detail.download")}
              onClick={() => imageFiles[lightboxIndex] && downloadOne(imageFiles[lightboxIndex])}
            >
              <Download className="w-6 h-6" />
            </button>,
            "close",
          ],
        }}
        labels={{
          Previous: t("candidates.detail.previous_file"),
          Next: t("candidates.detail.next_file"),
          Close: t("candidates.detail.close"),
          "Zoom in": t("candidates.detail.zoom_in"),
          "Zoom out": t("candidates.detail.zoom_out"),
          "Rotate counterclockwise": t("candidates.detail.rotate_left"),
          "Rotate clockwise": t("candidates.detail.rotate_right"),
          "Enter Fullscreen": t("candidates.detail.fullscreen"),
          "Exit Fullscreen": t("candidates.detail.exit_fullscreen"),
        }}
      />

      <FilePreviewDialog
        candidateId={candidateId}
        files={files}
        index={previewIndex}
        onIndexChange={setPreviewIndex}
        onDownload={downloadOne}
        imageSrc={imageSrc}
        isConverting={(file) => isHeic(file) && !(file.path in heicUrls)}
        onZoom={(file) => {
          setPreviewIndex(null)
          setLightboxIndex(imageFiles.indexOf(file))
        }}
      />
    </Card>
  )
}

function FilePreviewDialog({
  candidateId,
  files,
  index,
  onIndexChange,
  onDownload,
  imageSrc,
  isConverting,
  onZoom,
}: {
  candidateId: number | string
  files: Attachment[]
  index: number | null
  onIndexChange: (index: number | null) => void
  onDownload: (file: Attachment) => void
  /** Displayable URL of a picture (HEIC once converted), null otherwise. */
  imageSrc: (file: Attachment) => string | null
  isConverting: (file: Attachment) => boolean
  onZoom: (file: Attachment) => void
}) {
  const { t } = useLanguage()
  const file = index === null ? null : files[index]
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  // The file is fetched with the session (cross-origin API), then shown from a local URL.
  useEffect(() => {
    if (!file || !isPdf(file)) return
    let url: string | null = null
    let cancelled = false
    setBlobUrl(null)
    setFailed(false)
    candidatesApi
      .downloadFile(candidateId, file.path)
      .then((blob: Blob) => {
        if (cancelled) return
        // Typed blob, or the browser won't render the PDF inline.
        const typed = blob.type ? blob : new Blob([blob], { type: "application/pdf" })
        url = URL.createObjectURL(typed)
        setBlobUrl(url)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [candidateId, file])

  const go = (step: number) => {
    if (index === null) return
    onIndexChange((index + step + files.length) % files.length)
  }

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && onIndexChange(null)}>
      <DialogContent
        className="max-w-4xl w-[calc(100vw-2rem)] h-[85vh] flex flex-col gap-3 p-4"
        onKeyDown={(e) => {
          if (files.length < 2) return
          if (e.key === "ArrowRight") go(1)
          if (e.key === "ArrowLeft") go(-1)
        }}
      >
        {file && (
          <>
            <DialogHeader className="pr-8">
              <DialogTitle className="truncate">{file.label}</DialogTitle>
              <DialogDescription className="truncate">
                {file.name}
                {files.length > 1 && ` · ${(index ?? 0) + 1} / ${files.length}`}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 min-h-0 rounded-lg border bg-muted flex items-center justify-center overflow-hidden">
              {imageSrc(file) ? (
                <button
                  type="button"
                  onClick={() => onZoom(file)}
                  className="w-full h-full flex items-center justify-center cursor-zoom-in"
                  aria-label={t("candidates.detail.zoom_in")}
                  title={t("candidates.detail.zoom_in")}
                >
                  <img src={imageSrc(file)!} alt={file.label} className="max-w-full max-h-full object-contain" />
                </button>
              ) : isConverting(file) ? (
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              ) : isPdf(file) ? (
                failed ? (
                  <p className="text-sm text-muted-foreground">{t("candidates.detail.preview_failed")}</p>
                ) : !blobUrl ? (
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                ) : (
                  <iframe src={blobUrl} title={file.label} className="w-full h-full bg-white" />
                )
              ) : (
                <div className="flex flex-col items-center gap-3 text-center px-6 text-muted-foreground">
                  <FileText className="w-12 h-12 opacity-50" />
                  <p className="text-sm">{t("candidates.detail.preview_unavailable")}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-2">
                {files.length > 1 && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => go(-1)}>
                      <ChevronLeft className="w-4 h-4" /> {t("candidates.detail.previous_file")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => go(1)}>
                      {t("candidates.detail.next_file")} <ChevronRight className="w-4 h-4" />
                    </Button>
                  </>
                )}
              </div>
              <Button size="sm" onClick={() => onDownload(file)}>
                <Download className="w-4 h-4" /> {t("candidates.detail.download")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
