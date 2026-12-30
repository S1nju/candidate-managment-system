"use client";
import React, { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import axios from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardHeader,
  CardDescription,
} from "@/components/ui/card";
import { Loader2, CheckCircle2, FileText, Upload, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { fieldAutocomplete } from "@/lib/field-autocomplete";
import { isPreviewableImage, prepareImageUpload } from "@/lib/image-upload";
import { PublicPageControls } from "@/components/public-page-controls";
import { useToast } from "@/hooks/use-toast";

type Values = Record<string, any>;

type OfferProduct = { offer_id: number; name: string; fields?: any[] };
type OfferGroup = {
  company: { id: number; name: string; color: string | null };
  products: OfferProduct[];
};

/** Same limit as the server (PublicFormController::MAX_UPLOAD_KB). */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
// One screen of the form. Agency links chain: personal pages, then AUTO/VDI,
// then the offer picker, then one page per picked product that has questions.
type Step =
  | { key: string; kind: "fields"; title: string; fields: any[]; offerId?: number }
  | { key: string; kind: "status"; title: string; fields: any[] }
  | { key: string; kind: "offers"; title: string; fields: any[] };

const WORK_STATUSES = ["auto", "vdi"] as const;

const conditionsMet = (field: any, values: Values) =>
  (field.conditions ?? []).every((cond: any) => {
    if (!cond.field || !cond.operator) return true;
    const actual = String(values[cond.field] ?? "").trim();
    const expected = String(cond.value ?? "").trim();
    if (cond.operator === "equals") return actual === expected;
    if (cond.operator === "not_equals") return actual !== expected;
    return true;
  });

const fieldPages = (fields: any[], fallbackTitle: string) => {
  const pages = Array.from(new Set(fields.map((f) => f.page || 1))).sort(
    (a, b) => a - b,
  );
  return pages.map((page) => {
    const pageFields = fields.filter((f) => (f.page || 1) === page);
    return {
      page,
      title: pageFields[0]?.page_title || fallbackTitle,
      fields: pageFields,
    };
  });
};

export default function PublicFormPage() {
  const { uuid } = useParams();
  const searchParams = useSearchParams();
  const previewRequested = searchParams.get("preview") === "1";
  const { toast } = useToast();
  const { t } = useLanguage();
  const [form, setForm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Personal + AUTO/VDI answers (and every answer of a standalone form).
  const [formData, setFormData] = useState<Values>({});
  const [submitted, setSubmitted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  // Agency links only.
  const [workStatus, setWorkStatus] = useState<string>("");
  const [offerIds, setOfferIds] = useState<number[]>([]);
  const [offerData, setOfferData] = useState<Record<number, Values>>({});

  useEffect(() => {
    const fetchForm = async () => {
      try {
        const res = await axios.get(`/api/public/forms/${uuid}`, {
          params: previewRequested ? { preview: 1 } : undefined,
        });
        setForm(res.data);
      } catch (error) {
        console.error("Failed to load form", error);
      } finally {
        setLoading(false);
      }
    };
    fetchForm();
  }, [uuid, previewRequested]);

  const isPreview = previewRequested && !!form && form.status !== "active";
  const isAgency = !!form?.agency;
  const offerGroups: OfferGroup[] = form?.offers ?? [];
  const statusFields: any[] =
    (workStatus && form?.statuses?.[workStatus]?.fields) || [];

  const steps = useMemo<Step[]>(() => {
    if (!form) return [];
    const defaultTitle = t("apply.default_step_title");
    const list: Step[] = fieldPages(form.fields ?? [], defaultTitle).map((p) => ({
      key: `base-${p.page}`,
      kind: "fields",
      title: p.title,
      fields: p.fields,
    }));
    if (!isAgency) return list;

    list.push({ key: "status", kind: "status", title: t("apply.status_title"), fields: statusFields });
    if (offerGroups.length > 0) {
      list.push({ key: "offers", kind: "offers", title: t("apply.offers_title"), fields: [] });
    }
    for (const group of offerGroups) {
      for (const product of group.products) {
        if (!offerIds.includes(product.offer_id) || !product.fields?.length) continue;
        list.push({
          key: `offer-${product.offer_id}`,
          kind: "fields",
          title: `${group.company.name} — ${product.name}`,
          fields: product.fields,
          offerId: product.offer_id,
        });
      }
    }
    return list;
  }, [form, isAgency, offerGroups, offerIds, statusFields, t]);

  const valuesFor = (step: Step | undefined): Values =>
    step?.kind === "fields" && step.offerId ? (offerData[step.offerId] ?? {}) : formData;

  // Pages whose fields are all hidden by their conditions are skipped.
  const visibleSteps = steps.filter(
    (step) =>
      step.kind !== "fields" ||
      step.fields.some((f) => conditionsMet(f, valuesFor(step))),
  );
  const currentIndex = Math.min(stepIndex, Math.max(visibleSteps.length - 1, 0));
  const step = visibleSteps[currentIndex];
  const isFirstPage = currentIndex === 0;
  const isLastPage = currentIndex >= visibleSteps.length - 1;

  const setValue = (name: string, value: any) => {
    if (step?.kind === "fields" && step.offerId) {
      const offerId = step.offerId;
      setOfferData((prev) => ({ ...prev, [offerId]: { ...prev[offerId], [name]: value } }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const toggleOffer = (offerId: number, checked: boolean) => {
    setOfferIds((prev) =>
      checked ? [...prev, offerId] : prev.filter((id) => id !== offerId),
    );
  };

  const validateFields = (fields: any[], values: Values) => {
    for (const field of fields) {
      if (!conditionsMet(field, values)) continue;
      const value = values[field.name];
      const isEmpty =
        field.type === "checkbox_group"
          ? !Array.isArray(value) || value.length === 0
          : !value;

      if (field.validation_rules?.required && isEmpty) {
        toast({
          title: t("apply.missing_field_title").replace("{label}", field.label),
          description: t("apply.missing_field_desc"),
          variant: "destructive",
        });
        return false;
      }

      if (value instanceof File && value.size > MAX_UPLOAD_BYTES) {
        toast({
          title: t("apply.file_too_large_title").replace("{label}", field.label),
          description: t("apply.file_too_large_desc"),
          variant: "destructive",
        });
        return false;
      }

      const pattern = field.validation_rules?.pattern;
      if (pattern && value && typeof value === "string") {
        try {
          if (!new RegExp(pattern).test(value)) {
            toast({
              title: t("apply.invalid_field_title").replace("{label}", field.label),
              description:
                field.validation_rules?.pattern_message ||
                t("apply.invalid_field_desc"),
              variant: "destructive",
            });
            return false;
          }
        } catch {
          // Invalid regex configured on the field - skip rather than block the candidate
        }
      }
    }
    return true;
  };

  const validateStep = () => {
    if (!step) return true;
    if (step.kind === "status") {
      if (!workStatus) {
        toast({ title: t("apply.status_required"), variant: "destructive" });
        return false;
      }
      return validateFields(statusFields, formData);
    }
    if (step.kind === "offers") {
      if (offerIds.length === 0) {
        toast({ title: t("apply.offers_required"), variant: "destructive" });
        return false;
      }
      return true;
    }
    return validateFields(step.fields, valuesFor(step));
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStepIndex(currentIndex + 1);
    window.scrollTo(0, 0);
  };

  const handlePrevious = () => {
    setStepIndex(Math.max(currentIndex - 1, 0));
    window.scrollTo(0, 0);
  };

  const appendValues = (data: FormData, prefix: string, fields: any[], values: Values) => {
    for (const field of fields) {
      const value = values[field.name];
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        value.forEach((v) => data.append(`${prefix}[${field.name}][]`, v));
      } else {
        data.append(`${prefix}[${field.name}]`, value);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLastPage) {
      handleNext();
      return;
    }
    if (isPreview) {
      toast({ title: t("apply.preview_submit_disabled") });
      return;
    }
    if (!validateStep()) return;

    setSubmitting(true);
    try {
      const data = new FormData();
      appendValues(data, "fields", form.fields ?? [], formData);
      if (isAgency) {
        // Only the chosen status section is sent: the other one stays out.
        appendValues(data, "fields", statusFields, formData);
        data.append("work_status", workStatus);
        offerIds.forEach((id) => data.append("offer_ids[]", String(id)));
        for (const group of offerGroups) {
          for (const product of group.products) {
            if (!offerIds.includes(product.offer_id)) continue;
            appendValues(
              data,
              `offer_fields[${product.offer_id}]`,
              product.fields ?? [],
              offerData[product.offer_id] ?? {},
            );
          }
        }
      }

      const res = await axios.post(`/api/public/forms/${uuid}/submit`, data, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data.kyc_required) {
        toast({
          title: t("apply.submitted_title"),
          description: t("apply.redirecting_kyc"),
        });
        window.location.href = res.data.kyc_redirect_url;
      } else {
        setSubmitted(true);
      }
    } catch (error: any) {
      toast({
        title: t("apply.submit_failed"),
        description:
          error.response?.data?.message || t("apply.check_inputs"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!form) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("apply.not_found_title")}</h1>
          <p className="text-muted-foreground">
            {t("apply.not_found_desc")}
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-10 pb-10">
            <CheckCircle2 className="h-16 w-16 text-primary mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-2">{t("apply.thank_you_title")}</h2>
            <p className="text-muted-foreground">
              {t("apply.thank_you_desc")}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const values = valuesFor(step);
  const visibleFields = (step?.kind === "status" ? statusFields : (step?.fields ?? [])).filter(
    (f: any) => conditionsMet(f, values),
  );
  const totalPagesCount = visibleSteps.length;
  const progress = totalPagesCount ? ((currentIndex + 1) / totalPagesCount) * 100 : 100;

  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <PublicPageControls className="fixed top-4 right-4 z-10" />
      <div className="max-w-2xl mx-auto space-y-4 pt-8">
        {isPreview && (
          <div className="rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-sm text-foreground text-center">
            {t("apply.preview_banner")}
          </div>
        )}
        {totalPagesCount > 1 && (
          <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-primary h-full transition-all duration-500 ease-in-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        <Card>
          <CardHeader className="text-center">
            {totalPagesCount > 1 && (
              <p className="text-primary font-semibold text-sm mt-2 first:mt-0 uppercase tracking-wider">
                {t("apply.step_of")
                  .replace("{current}", String(currentIndex + 1))
                  .replace("{total}", String(totalPagesCount))
                  .replace("{title}", step?.title ?? "")}
              </p>
            )}
            {form.description && isFirstPage && (
              <CardDescription className="text-lg mt-2 first:mt-0">
                {form.description}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {step?.kind === "status" && (
                <div className="space-y-2">
                  <Label className="text-base font-semibold">
                    {t("apply.status_title")} <span className="text-destructive">*</span>
                  </Label>
                  <p className="text-sm text-muted-foreground">{t("apply.status_desc")}</p>
                  <RadioGroup
                    value={workStatus}
                    onValueChange={setWorkStatus}
                    className="grid grid-cols-2 gap-3 pt-2"
                  >
                    {WORK_STATUSES.map((status) => (
                      <Label
                        key={status}
                        htmlFor={`work-status-${status}`}
                        className="flex cursor-pointer items-center gap-3 rounded-lg border p-4 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                      >
                        <RadioGroupItem value={status} id={`work-status-${status}`} />
                        {t(`apply.status_${status}`)}
                      </Label>
                    ))}
                  </RadioGroup>
                </div>
              )}

              {visibleFields.map((field: any) => (
                <div key={field.id} className="space-y-2">
                  <FieldInput field={field} values={values} setValue={setValue} />
                </div>
              ))}

              {step?.kind === "offers" && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t("apply.offers_desc")}
                  </p>
                  {offerGroups.map((group) => (
                    <div key={group.company.id} className="rounded-lg border">
                      <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: group.company.color ?? "#3b82f6" }}
                        />
                        <span className="font-semibold">{group.company.name}</span>
                      </div>
                      <div className="space-y-2 px-4 py-3">
                        {group.products.map((product) => {
                          const id = `offer-${product.offer_id}`;
                          return (
                            <div key={product.offer_id} className="flex items-center gap-2">
                              <Checkbox
                                id={id}
                                checked={offerIds.includes(product.offer_id)}
                                onCheckedChange={(checked) =>
                                  toggleOffer(product.offer_id, checked === true)
                                }
                              />
                              <Label htmlFor={id} className="cursor-pointer font-normal">
                                {product.name}
                              </Label>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-4 pt-4">
                {!isFirstPage && (
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 h-12 text-lg"
                    onClick={handlePrevious}
                  >
                    {t("apply.previous")}
                  </Button>
                )}

                {/* Distinct keys: reusing one element while its type flips to
                    "submit" mid-click would submit the form on "Next". */}
                {isLastPage ? (
                  <Button
                    key="submit"
                    type="submit"
                    className="flex-1 h-12 text-lg"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        {t("apply.submitting")}
                      </>
                    ) : (
                      t("apply.submit")
                    )}
                  </Button>
                ) : (
                  <Button
                    key="next"
                    type="button"
                    className="flex-1 h-12 text-lg"
                    onClick={handleNext}
                  >
                    {t("apply.next")}
                  </Button>
                )}
              </div>

              <p className="text-center text-xs text-muted-foreground mt-4">
                {t("apply.secured_by")}
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FieldInput({
  field,
  values,
  setValue,
}: {
  field: any;
  values: Values;
  setValue: (name: string, value: any) => void;
}) {
  const { t } = useLanguage();
  return (
    <>
        <Label htmlFor={field.name}>
          {field.label}
          {field.validation_rules?.required && (
            <span className="text-destructive ml-1">*</span>
          )}
        </Label>

        {field.type === "textarea" ? (
          <div className="space-y-1">
            <Textarea
              id={field.name}
              name={field.name}
              {...fieldAutocomplete(field)}
              required={field.validation_rules?.required}
              value={values[field.name] || ""}
              onChange={(e) => {
                const value = e.target.value;
                if (
                  !field.validation_rules?.max ||
                  value.length <= field.validation_rules.max
                ) {
                  setValue(field.name, value);
                }
              }}
              placeholder={t("apply.type_placeholder").replace("{label}", field.label.toLowerCase())}
              maxLength={field.validation_rules?.max}
            />
            {field.validation_rules?.max && (
              <p className="text-xs text-muted-foreground text-right">
                {(values[field.name] || "").length} /{" "}
                {field.validation_rules.max}
              </p>
            )}
          </div>
        ) : field.type === "select" ? (
          <Select
            value={values[field.name] || ""}
            onValueChange={(val) =>
              setValue(field.name, val)
            }
          >
            <SelectTrigger>
              <SelectValue
                placeholder={t("apply.choose_placeholder").replace("{label}", field.label.toLowerCase())}
              />
            </SelectTrigger>
            <SelectContent>
              {field.validation_rules?.options?.map((opt: string) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : field.type === "radio" ? (
          <RadioGroup
            value={values[field.name] || ""}
            onValueChange={(val) =>
              setValue(field.name, val)
            }
            className="flex flex-col gap-2 pt-2"
          >
            {field.validation_rules?.options?.map((opt: string) => (
              <div key={opt} className="flex items-center space-x-2">
                <RadioGroupItem
                  value={opt}
                  id={`${field.name}-${opt}`}
                />
                <Label
                  htmlFor={`${field.name}-${opt}`}
                  className="font-normal"
                >
                  {opt}
                </Label>
              </div>
            ))}
          </RadioGroup>
        ) : field.type === "checkbox_group" ? (
          <div className="flex flex-col gap-2 pt-2">
            {field.validation_rules?.options?.map((opt: string) => {
              const selected: string[] = Array.isArray(
                values[field.name],
              )
                ? values[field.name]
                : [];
              return (
                <div
                  key={opt}
                  className="flex items-center space-x-2"
                >
                  <Checkbox
                    id={`${field.name}-${opt}`}
                    checked={selected.includes(opt)}
                    onCheckedChange={(checked: boolean) => {
                      const next = checked
                        ? [...selected, opt]
                        : selected.filter((v) => v !== opt);
                      setValue(field.name, next);
                    }}
                  />
                  <Label
                    htmlFor={`${field.name}-${opt}`}
                    className="font-normal"
                  >
                    {opt}
                  </Label>
                </div>
              );
            })}
          </div>
        ) : field.type === "file" || field.type === "image" ? (
          <FilePicker field={field} value={values[field.name]} onChange={(file) => setValue(field.name, file)} />
        ) : (
          <div className="space-y-1">
            <Input
              id={field.name}
              name={field.name}
              type={field.type}
              {...fieldAutocomplete(field)}
              required={field.validation_rules?.required}
              value={values[field.name] || ""}
              onChange={(e) => {
                const value = e.target.value;
                if (
                  field.type === "text" &&
                  field.validation_rules?.max &&
                  value.length > field.validation_rules.max
                ) {
                  return;
                }
                setValue(field.name, value);
              }}
              placeholder={t("apply.type_placeholder").replace("{label}", field.label.toLowerCase())}
              maxLength={field.validation_rules?.max}
              min={field.validation_rules?.min}
            />
            {field.type === "text" && field.validation_rules?.max && (
              <p className="text-xs text-muted-foreground text-right">
                {(values[field.name] || "").length} /{" "}
                {field.validation_rules.max}
              </p>
            )}
          </div>
        )}
    </>
  );
}

/** Readable format list for an "accept" rule: "image/*,.pdf" -> "PDF, JPG, PNG, HEIC". */
function acceptedFormats(accept: string): string {
  const formats = accept.split(",").flatMap((token) => {
    const value = token.trim().toLowerCase();
    if (value === "image/*") return ["JPG", "PNG", "HEIC"];
    if (value === "application/pdf") return ["PDF"];
    if (value === ".jpeg") return [];
    return value.startsWith(".") ? [value.slice(1).toUpperCase()] : [];
  });
  return [...new Set(formats)].sort((a, b) => (a === "PDF" ? -1 : b === "PDF" ? 1 : 0)).join(", ");
}

/**
 * File field with our own translated button: the browser's native one
 * ("Choose file / No file chosen") follows the browser language, not the page's.
 */
function FilePicker({
  field,
  value,
  onChange,
}: {
  field: any;
  value: unknown;
  onChange: (file: File | null) => void;
}) {
  const { t } = useLanguage();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const file = value instanceof File ? value : null;
  const accept: string =
    field.type === "image"
      ? "image/*"
      : field.validation_rules?.accept ||
        (field.name.includes("photo") || field.name.includes("image") ? "image/*" : ".pdf,.doc,.docx");
  const sizeKb = file ? file.size / 1024 : 0;

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={field.name}
        name={field.name}
        type="file"
        accept={accept}
        className="sr-only"
        // Only while empty, or the browser would block the form after a removal.
        required={field.validation_rules?.required && !file}
        onChange={async (e) => {
          const picked = e.target.files?.[0];
          if (picked) onChange(await prepareImageUpload(picked));
        }}
      />

      {file ? (
        <div className="flex items-center gap-3 p-3 border rounded-lg bg-muted/50">
          {isPreviewableImage(file) ? (
            <div className="h-16 w-16 rounded overflow-hidden border bg-card flex-shrink-0">
              <img
                src={URL.createObjectURL(file)}
                alt={t("apply.preview_alt")}
                className="h-full w-full object-cover"
                onLoad={(e) => URL.revokeObjectURL((e.target as HTMLImageElement).src)}
              />
            </div>
          ) : (
            <div className="h-16 w-16 rounded border bg-card flex items-center justify-center flex-shrink-0">
              <FileText className="h-8 w-8 text-primary" />
            </div>
          )}
          <div className="flex-1 min-w-0 text-sm">
            <p className="font-medium truncate">{file.name}</p>
            <p className="text-muted-foreground">
              {sizeKb >= 1024
                ? `${(sizeKb / 1024).toFixed(1)} ${t("apply.file_unit_mb")}`
                : `${sizeKb.toFixed(0)} ${t("apply.file_unit_kb")}`}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            {t("apply.file_replace")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive"
            aria-label={t("apply.file_remove")}
            onClick={() => {
              onChange(null);
              // Lets the same file be picked again.
              if (inputRef.current) inputRef.current.value = "";
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full flex items-center gap-3 rounded-md border border-dashed border-input bg-transparent px-3 py-3 text-left text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        >
          <Upload className="h-4 w-4 text-primary flex-shrink-0" />
          <span className="font-medium">{t("apply.file_choose")}</span>
          <span className="text-muted-foreground truncate">{t("apply.file_none")}</span>
        </button>
      )}

      <p className="text-xs text-muted-foreground">
        {t("apply.file_formats").replace("{formats}", acceptedFormats(accept) || t("apply.file_any_format"))}
      </p>
    </div>
  );
}
