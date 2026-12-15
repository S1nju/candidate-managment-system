"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { LanguageSwitcher } from "@/components/language-switcher"
import { useLanguage } from "@/context/language-context"
import { cn } from "@/lib/utils"

/** Language + theme switch shown on the public (candidate-facing) pages. */
export function PublicPageControls({ className }: { className?: string }) {
    const { t } = useLanguage()
    const { resolvedTheme, setTheme } = useTheme()

    return (
        <div className={cn("flex items-center gap-1 rounded-lg border bg-card/80 backdrop-blur p-1 shadow-sm", className)}>
            <div className="w-36">
                <LanguageSwitcher />
            </div>
            <Button
                variant="ghost"
                size="icon"
                aria-label={t("header.toggle_theme")}
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
                <Sun className="h-4 w-4 hidden dark:block" />
                <Moon className="h-4 w-4 dark:hidden" />
            </Button>
        </div>
    )
}
