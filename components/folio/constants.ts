import type { TemplateId } from "@/lib/templates";

export const ROMAN = ["I", "II", "III", "IV", "V"] as const;

export const FOLIO_LABELS: Record<TemplateId, string> = {
  meeting: "Acta Concilii",
  email: "Epistola",
  weekly: "Hebdomadaria",
  proposal: "Propositio",
  dingtalk: "Nuntius Brevis",
};
