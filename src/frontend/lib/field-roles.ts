/**
 * Who fills a placed contract element, and the colour code used for it on every
 * placement / signing screen: candidate = blue, admin = orange, automatic data = slate.
 * Class strings are literal so Tailwind picks them up.
 */

export type FieldRole = "candidate" | "admin" | "auto"

const CANDIDATE_FIELDS = new Set(["signature", "initials", "text_input"])
const ADMIN_FIELDS = new Set(["admin_signature", "admin_initials"])

/** Role of a contract mapping (source + field_name). Library "text" elements map to "text_input". */
export function fieldRole(fieldName?: string | null, source?: string | null): FieldRole {
  if (source && source !== "system") return "auto"
  if (fieldName && ADMIN_FIELDS.has(fieldName)) return "admin"
  if (fieldName && CANDIDATE_FIELDS.has(fieldName)) return "candidate"
  return "auto"
}

export interface RoleStyle {
  /** Image / box placeholder: border + fill + label colour */
  box: string
  /** Selected box ring */
  ring: string
  /** Text placeholder (idle / selected) */
  text: string
  textSelected: string
  /** Small solid accents: resize handle, anchor dot, legend swatch */
  solid: string
  /** Icon colour in tool lists */
  icon: string
}

export const ROLE_STYLES: Record<FieldRole, RoleStyle> = {
  candidate: {
    box: "border-blue-600 bg-blue-500/15 text-blue-800",
    ring: "ring-blue-600",
    text: "bg-blue-500/10 outline outline-1 outline-dashed outline-blue-500/70 hover:bg-blue-500/20",
    textSelected: "bg-blue-500/20 outline outline-2 outline-blue-600",
    solid: "bg-blue-600",
    icon: "text-blue-600",
  },
  admin: {
    box: "border-orange-500 bg-orange-500/15 text-orange-800",
    ring: "ring-orange-500",
    text: "bg-orange-500/10 outline outline-1 outline-dashed outline-orange-500/70 hover:bg-orange-500/20",
    textSelected: "bg-orange-500/20 outline outline-2 outline-orange-500",
    solid: "bg-orange-500",
    icon: "text-orange-500",
  },
  auto: {
    box: "border-slate-500 bg-slate-500/10 text-slate-700",
    ring: "ring-slate-600",
    text: "bg-slate-500/10 outline outline-1 outline-dashed outline-slate-500/70 hover:bg-slate-500/20",
    textSelected: "bg-slate-500/20 outline outline-2 outline-slate-600",
    solid: "bg-slate-600",
    icon: "text-slate-500",
  },
}
