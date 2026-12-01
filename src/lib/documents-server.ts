import { strFromU8, unzipSync } from "fflate";
import { generateWithFiles } from "@/lib/gemini";
import { MIN_PDF_TEXT_CHARS, cleanDocumentText, docxXmlToText, documentKind } from "@/lib/documents";
import type { StoredDocument } from "@/lib/tutor-history";

/** Pages of a scanned PDF read by the AI (it reads them as images). */
const SCAN_PROMPT = `Transcribe all the text of this document exactly, page by page, in reading order. Keep paragraphs and line breaks; skip page numbers, headers and footers. Return ONLY JSON: {"text": "..."}`;

async function pdfText(bytes: Buffer): Promise<string> {
  // pdf-parse stays outside the bundle (next.config serverExternalPackages).
  const { PDFParse } = await import("pdf-parse");
  // A copy: pdf.js may take over the buffer it reads, and a scan still needs the original.
  const parser = new PDFParse({ data: new Uint8Array(bytes) });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy().catch(() => {});
  }
}

/** A scanned PDF has no text layer: the AI reads its pages. */
async function scannedPdfText(bytes: Buffer): Promise<string> {
  const raw = (await generateWithFiles(SCAN_PROMPT, [{ data: bytes.toString("base64"), mimeType: "application/pdf" }], { temperature: 0 })) as { text?: unknown } | null;
  return typeof raw?.text === "string" ? raw.text : "";
}

function docxText(bytes: Buffer): string {
  const files = unzipSync(new Uint8Array(bytes), { filter: (f) => f.name === "word/document.xml" });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("Not a Word document");
  return docxXmlToText(strFromU8(xml));
}

/**
 * The text of one document for the tutor, or null when it can't be read
 * (damaged file, a scan the AI couldn't read, or no text at all).
 */
export async function readDocument(file: File): Promise<StoredDocument | null> {
  const kind = documentKind(file.name, file.type);
  if (!kind) return null;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    let raw = kind === "pdf" ? await pdfText(bytes) : kind === "docx" ? docxText(bytes) : bytes.toString("utf8");
    if (kind === "pdf" && cleanDocumentText(raw).text.length < MIN_PDF_TEXT_CHARS) raw = await scannedPdfText(bytes);
    const { text, truncated } = cleanDocumentText(raw);
    if (!text) return null;
    return { name: file.name.slice(0, 120), text, ...(truncated ? { truncated: true } : {}) };
  } catch (err) {
    console.error("[tutor-docs] Couldn't read", kind, err);
    return null;
  }
}
