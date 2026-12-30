"use client"

import Link from "next/link"
import useSWR from "swr"
import { catalogApi, type FormSectionsSummary, type SectionKind } from "@/services/api/catalog.api"
import { useAuth } from "@/hooks/use-auth"
import { PERMISSIONS, usePermissions } from "@/hooks/use-permissions"
import { useLanguage } from "@/context/language-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertTriangle, Briefcase, Building, IdCard, Loader2, Pencil, User } from "lucide-react"

const ICONS: Record<SectionKind, typeof User> = { base: User, auto: Briefcase, vdi: IdCard }

/** The agency questionnaire: base → AUTO or VDI → questions of each picked product. */
export default function QuestionnairePage() {
  useAuth({ middleware: "auth" })
  const { t } = useLanguage()
  const canManage = usePermissions().can(PERMISSIONS.QUESTIONNAIRE_MANAGE)

  const { data, isLoading } = useSWR<FormSectionsSummary>("/api/form-sections", () => catalogApi.getFormSections())

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("questionnaire.title")}</h1>
        <p className="text-muted-foreground max-w-3xl">{t("questionnaire.desc")}</p>
      </div>

      {isLoading || !data ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          {data.duplicates.length > 0 && (
            <Card className="border-amber-500/50 bg-amber-500/5">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  {t("questionnaire.duplicates_title")}
                </CardTitle>
                <CardDescription>{t("questionnaire.duplicates_desc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {data.duplicates.map((duplicate) => (
                    <li key={duplicate.name}>
                      <code className="font-mono font-semibold">{duplicate.name}</code>
                      <span className="text-muted-foreground"> — {duplicate.sections.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {data.sections.map((section) => {
              const Icon = ICONS[section.kind]
              return (
                <Card key={section.kind} className="flex flex-col">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Icon className="h-5 w-5 text-primary" />
                      {t(`questionnaire.${section.kind}_title`)}
                    </CardTitle>
                    <CardDescription>{t(`questionnaire.${section.kind}_desc`)}</CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto flex items-center justify-between gap-2">
                    <span className="text-sm text-muted-foreground">
                      {section.fields_count} {t("questionnaire.fields")}
                    </span>
                    {canManage && <Button asChild size="sm" variant="outline">
                      <Link href={`/dashboard/forms/${section.id}/edit`} className="flex items-center gap-2">
                        <Pencil className="h-4 w-4" />
                        {t("questionnaire.edit")}
                      </Link>
                    </Button>}
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building className="h-5 w-5 text-primary" />
                {t("questionnaire.offers_title")}
              </CardTitle>
              <CardDescription>{t("questionnaire.offers_desc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/companies">{t("questionnaire.offers_link")}</Link>
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
