"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useAuth } from "@/hooks/use-auth"
import { useLanguage } from "@/context/language-context"
import { WIKI_CONTENT, type WikiIcon, type WikiSection } from "@/lib/wiki-content"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  ArrowRight,
  BookOpen,
  Building,
  FileCheck,
  Lightbulb,
  Library,
  ListChecks,
  MapPin,
  Move,
  Package,
  Search,
  User,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react"

const ICONS: Record<WikiIcon, LucideIcon> = {
  overview: Workflow,
  library: Library,
  signatures: FileCheck,
  companies: Building,
  editor: Move,
  products: Package,
  questionnaire: ListChecks,
  agencies: MapPin,
  candidates: User,
  users: Users,
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

function matches(section: WikiSection, query: string): boolean {
  if (!query) return true
  const haystack = [
    section.title,
    section.summary,
    ...section.blocks.flatMap((b) => [b.title, ...b.steps]),
    ...(section.tips ?? []),
  ].join(" ")
  return normalize(haystack).includes(query)
}

export default function WikiPage() {
  useAuth({ middleware: "auth" })
  const { language } = useLanguage()
  const content = WIKI_CONTENT[language] ?? WIKI_CONTENT.fr
  const [search, setSearch] = useState("")

  const query = normalize(search.trim())
  const sections = useMemo(() => content.sections.filter((s) => matches(s, query)), [content, query])

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <BookOpen className="size-6" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{content.title}</h1>
          <p className="text-muted-foreground">{content.subtitle}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={content.search}
              className="pl-8"
            />
          </div>
          <nav className="rounded-lg border bg-card p-2">
            <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {content.toc}
            </p>
            <ol className="space-y-0.5">
              {content.sections.map((s, i) => {
                const Icon = ICONS[s.icon]
                const visible = sections.includes(s)
                return (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted ${
                        visible ? "" : "opacity-40"
                      }`}
                    >
                      <span className="w-4 text-right text-xs text-muted-foreground">{i + 1}</span>
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{s.title}</span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </nav>
        </aside>

        <div className="space-y-6">
          {sections.length === 0 && (
            <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{content.no_result}</p>
          )}
          {sections.map((section) => {
            const Icon = ICONS[section.icon]
            const index = content.sections.indexOf(section) + 1
            return (
              <Card key={section.id} id={section.id} className="scroll-mt-20">
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                  <div className="flex items-start gap-3">
                    <div className="rounded-md bg-muted p-2">
                      <Icon className="size-5" />
                    </div>
                    <div className="space-y-1">
                      <CardTitle className="text-xl">
                        <span className="mr-2 text-muted-foreground">{index}.</span>
                        {section.title}
                      </CardTitle>
                      <CardDescription className="text-sm leading-relaxed">{section.summary}</CardDescription>
                    </div>
                  </div>
                  {section.href && (
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link href={section.href}>
                        {content.open}
                        <ArrowRight className="ml-1 size-4" />
                      </Link>
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-5 md:grid-cols-2">
                    {section.blocks.map((block) => (
                      <div key={block.title} className="rounded-lg border p-4">
                        <h3 className="mb-3 font-semibold">{block.title}</h3>
                        <ol className="space-y-2">
                          {block.steps.map((step, i) => (
                            <li key={i} className="flex gap-3 text-sm leading-relaxed">
                              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                                {i + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                  {section.tips && section.tips.length > 0 && (
                    <div className="rounded-lg border border-amber-300/60 bg-amber-50 p-4 text-sm dark:border-amber-500/30 dark:bg-amber-950/30">
                      <p className="mb-2 flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                        <Lightbulb className="size-4" />
                        {content.tips}
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-amber-900/90 dark:text-amber-100/90">
                        {section.tips.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}
