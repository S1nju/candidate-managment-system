"use client"

import { useEffect, useRef, useState } from "react"
import { Dancing_Script, Caveat, Qwitcher_Grypen, Reenie_Beanie, Shadows_Into_Light } from "next/font/google"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { useLanguage } from "@/context/language-context"

const dancingScript = Dancing_Script({ subsets: ["latin"], weight: "700" })
const caveat = Caveat({ subsets: ["latin"], weight: "700" })
const qwitcherGrypen = Qwitcher_Grypen({ subsets: ["latin"], weight: "700" })
const reenieBeanie = Reenie_Beanie({ subsets: ["latin"], weight: "400" })
const shadowsIntoLight = Shadows_Into_Light({ subsets: ["latin"], weight: "400" })

/** Handwriting fonts offered for signatures and initials. `scale` evens out their visual size. */
export const HANDWRITING_FONTS = [
    { id: "dancing-script", label: "Dancing Script", font: dancingScript, weight: 700, scale: 1 },
    { id: "caveat", label: "Caveat", font: caveat, weight: 700, scale: 1.05 },
    { id: "qwitcher-grypen", label: "Qwitcher Grypen", font: qwitcherGrypen, weight: 700, scale: 1.45 },
    { id: "reenie-beanie", label: "Reenie Beanie", font: reenieBeanie, weight: 400, scale: 1.15 },
    { id: "shadows-into-light", label: "Shadows Into Light", font: shadowsIntoLight, weight: 400, scale: 0.95 },
] as const

export type HandwritingFontId = typeof HANDWRITING_FONTS[number]["id"]

/** Text + font chosen in the dialog, remembered by the page to pre-fill the next box. */
export interface HandwritingChoice {
    text: string
    fontId: HandwritingFontId
}

const fontById = (id?: string) => HANDWRITING_FONTS.find(f => f.id === id) ?? HANDWRITING_FONTS[0]

interface HandwrittenSignatureDialogProps {
    open: boolean
    mode: "signature" | "initials"
    defaultText?: string
    /** Previous choice (text + font): pre-fills the dialog instead of defaultText. */
    initialChoice?: HandwritingChoice | null
    onOpenChange: (open: boolean) => void
    /** Receives a JPEG data URL of the text rendered in the chosen handwriting font on white. */
    onConfirm: (dataUrl: string, choice: HandwritingChoice) => void
}

function initialsOf(name: string) {
    return name
        .split(/[\s-]+/)
        .filter(Boolean)
        .map(part => part[0])
        .join("")
        .slice(0, 4)
        .toUpperCase()
}

async function renderHandwriting(text: string, mode: "signature" | "initials", fontId: HandwritingFontId): Promise<string> {
    const width = mode === "signature" ? 800 : 400
    const height = 240
    const choice = fontById(fontId)
    const family = choice.font.style.fontFamily
    const weight = choice.weight
    try {
        await document.fonts.load(`${weight} 100px ${family}`, text)
    } catch {
        // fall back to the cursive stack below
    }

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = "#111111"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"

    // Shrink the text until it fits the canvas width
    let size = Math.round(140 * choice.scale)
    do {
        ctx.font = `${weight} ${size}px ${family}, cursive`
        size -= 6
    } while (ctx.measureText(text).width > width - 60 && size > 24)
    ctx.fillText(text, width / 2, height / 2)

    return canvas.toDataURL("image/jpeg", 0.92)
}

export function HandwrittenSignatureDialog({ open, mode, defaultText = "", initialChoice, onOpenChange, onConfirm }: HandwrittenSignatureDialogProps) {
    const { t } = useLanguage()
    const [text, setText] = useState("")
    const [fontId, setFontId] = useState<HandwritingFontId>(HANDWRITING_FONTS[0].id)
    const [busy, setBusy] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (open) {
            if (initialChoice?.text) {
                setText(initialChoice.text)
                setFontId(fontById(initialChoice.fontId).id)
            } else {
                setText(mode === "initials" ? initialsOf(defaultText) : defaultText)
            }
            setTimeout(() => inputRef.current?.focus(), 50)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, mode, defaultText])

    const confirm = async () => {
        const value = text.trim()
        if (!value) return
        setBusy(true)
        try {
            onConfirm(await renderHandwriting(value, mode, fontId), { text: value, fontId })
        } finally {
            setBusy(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{t(mode === "initials" ? "public_sign.dialog.initials_title" : "public_sign.dialog.signature_title")}</DialogTitle>
                    <DialogDescription>{t(mode === "initials" ? "public_sign.dialog.initials_desc" : "public_sign.dialog.signature_desc")}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="handwritten-text">{t(mode === "initials" ? "public_sign.dialog.initials_label" : "public_sign.dialog.name_label")}</Label>
                        <Input
                            id="handwritten-text"
                            ref={inputRef}
                            value={text}
                            maxLength={mode === "initials" ? 4 : 60}
                            onChange={e => setText(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && confirm()}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label>{t("public_sign.dialog.font_label")}</Label>
                        <div role="radiogroup" className="grid grid-cols-2 gap-2">
                            {HANDWRITING_FONTS.map(f => (
                                <button
                                    key={f.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={fontId === f.id}
                                    aria-label={f.label}
                                    title={f.label}
                                    onClick={() => setFontId(f.id)}
                                    className={`h-14 rounded-lg border bg-white px-2 text-black truncate transition-colors ${fontId === f.id ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/50"}`}
                                >
                                    <span className={f.font.className} style={{ fontSize: Math.round(26 * f.scale) }}>
                                        {text.trim() || f.label}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label className="text-muted-foreground">{t("public_sign.dialog.preview")}</Label>
                        <div className="h-28 rounded-lg border bg-white flex items-center justify-center overflow-hidden px-4">
                            <span className={`${fontById(fontId).font.className} text-black whitespace-nowrap`} style={{ fontSize: Math.round((mode === "initials" ? 56 : 48) * fontById(fontId).scale) }}>
                                {text}
                            </span>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
                    <Button onClick={confirm} disabled={busy || !text.trim()}>{t("public_sign.dialog.validate")}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
