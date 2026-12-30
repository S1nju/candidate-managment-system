/**
 * Browser autofill hints for questionnaire fields, so phones and browsers
 * suggest the candidate's saved name, address, phone, email...
 * Fields are matched by name (admins can add their own fields, so common
 * spellings are covered), then by input type.
 */

type Hints = { autoComplete?: string; inputMode?: "text" | "numeric" | "tel" | "email" }

const BY_NAME: Array<[RegExp, Hints]> = [
  [/^(last_?name|nom|surname|family_?name)$/, { autoComplete: "family-name" }],
  [/^(first_?name|prenom|given_?name)$/, { autoComplete: "given-name" }],
  [/^(full_?name|name)$/, { autoComplete: "name" }],
  [/^(dob|birth_?date|date_of_birth|birthday)$/, { autoComplete: "bday" }],
  [/^(postal_?code|zip(_?code)?|code_?postal)$/, { autoComplete: "postal-code", inputMode: "numeric" }],
  [/^(city|ville|town)$/, { autoComplete: "address-level2" }],
  [/^country$/, { autoComplete: "country-name" }],
  [/^(address_?line_?2|address_?complement|complement)$/, { autoComplete: "address-line2" }],
  [/^(address|street|street_?address|adresse)$/, { autoComplete: "street-address" }],
  [/^(phone|mobile|telephone|tel|phone_?number)$/, { autoComplete: "tel", inputMode: "tel" }],
  // Someone else's number: no autofill from the candidate's own profile.
  [/phone/, { autoComplete: "off", inputMode: "tel" }],
  [/^e?mail$/, { autoComplete: "email", inputMode: "email" }],
  [/^(iban)$/, { autoComplete: "off" }],
  [/^(siret|siren|social_security_number)$/, { autoComplete: "off", inputMode: "numeric" }],
  [/^(company|company_?name|organization|societe)$/, { autoComplete: "organization" }],
  [/^(job_?title|position|poste)$/, { autoComplete: "organization-title" }],
]

export function fieldAutocomplete(field: { name: string; type?: string }): Hints {
  const name = field.name.toLowerCase()
  for (const [pattern, hints] of BY_NAME) {
    if (!pattern.test(name)) continue
    // "street-address" is multi-line: single-line inputs take the first line.
    if (hints.autoComplete === "street-address" && field.type !== "textarea") {
      return { autoComplete: "address-line1" }
    }
    return hints
  }
  if (field.type === "email") return { autoComplete: "email", inputMode: "email" }
  if (field.type === "tel") return { autoComplete: "tel", inputMode: "tel" }
  return {}
}
