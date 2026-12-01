/**
 * Documents for the Pro tutor (PDF, Word .docx, plain text): which files are
 * accepted and how their text is cleaned. Pure helpers; the reading itself is
 * in documents-server.
 */

export type DocumentKind = "pdf" | "docx" | "txt";

/** Documents per message and their size. */
export const MAX_TUTOR_DOCUMENTS = 2;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
/** Text kept from one document (about 15 pages). */
export const MAX_DOCUMENT_CHARS = 30_000;
/** Below this, a PDF has no text layer (a scan) and is read as images. */
export const MIN_PDF_TEXT_CHARS = 40;

/** File picker filter for the chat. */
export const DOCUMENT_ACCEPT = ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

const BY_TYPE: Record<string, DocumentKind> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

/** The kind of document from its type or, as browsers often leave it empty, its extension. Old .doc files aren't supported. */
export function documentKind(name: string, type: string): DocumentKind | null {
  if (BY_TYPE[type]) return BY_TYPE[type];
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext === "pdf" || ext === "docx" || ext === "txt" ? ext : null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? "";
  });
}

/** Text runs, tabs, line breaks and paragraph ends of a Word document.xml, in order. */
const DOCX_TOKEN = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>/g;

/** Plain text of a Word document.xml: one line per paragraph, tabs and line breaks kept. */
export function docxXmlToText(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(DOCX_TOKEN)) {
    if (m[1] !== undefined) out += m[1];
    else out += m[0] === "<w:tab/>" ? "\t" : "\n";
  }
  return decodeXml(out);
}

/**
 * Tidy extracted text: no page markers or control characters, at most one
 * blank line in a row, and cut to `max` characters.
 */
export function cleanDocumentText(text: string, max = MAX_DOCUMENT_CHARS): { text: string; truncated: boolean } {
  const clean = text
    .replace(/\r\n?/g, "\n")
    .replace(/^\s*-- \d+ of \d+ --\s*$/gm, "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return clean.length > max ? { text: clean.slice(0, max).trimEnd(), truncated: true } : { text: clean, truncated: false };
}

/** Why a set of documents can't be sent, or null when it can. */
export function documentError(files: readonly { name: string; type: string; size: number }[]): "count" | "type" | "size" | null {
  if (files.length > MAX_TUTOR_DOCUMENTS) return "count";
  for (const f of files) {
    if (!documentKind(f.name, f.type)) return "type";
    if (f.size > MAX_DOCUMENT_BYTES) return "size";
  }
  return null;
}
