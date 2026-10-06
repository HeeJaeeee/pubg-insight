/** Structured legal document (rendered by scenes/legal/LegalDocument). */
export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[]; ordered?: boolean }
  | { kind: "table"; caption: string; head: readonly string[]; rows: readonly (readonly string[])[] }
  | { kind: "links"; items: readonly { label: string; href: string; detail: string }[] }
  | { kind: "note"; text: string };

export interface LegalSection {
  id: string;
  title: string;
  blocks: readonly LegalBlock[];
}

export interface LegalDocumentModel {
  kind: "privacy" | "terms";
  title: string;
  lead: string;
  version: string;
  effectiveDate: string;
  sections: readonly LegalSection[];
}
