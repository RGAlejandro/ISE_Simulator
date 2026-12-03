import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/gemini", () => ({ generateWithFiles: vi.fn() }));

import { jsPDF } from "jspdf";
import { strToU8, zipSync } from "fflate";
import { generateWithFiles } from "@/lib/gemini";
import { readDocument } from "@/lib/documents-server";
import { MAX_DOCUMENT_CHARS } from "@/lib/documents";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function pdf(lines: string[][]): File {
  const doc = new jsPDF();
  lines.forEach((page, i) => {
    if (i > 0) doc.addPage();
    page.forEach((l, j) => doc.text(l, 10, 10 + j * 10));
  });
  return new File([doc.output("arraybuffer")], "notes.pdf", { type: "application/pdf" });
}

function docx(xml: string, name = "word/document.xml"): File {
  const zip = zipSync({ "[Content_Types].xml": strToU8("<Types/>"), [name]: strToU8(xml) });
  return new File([new Uint8Array(zip)], "essay.docx", { type: DOCX });
}

describe("readDocument", () => {
  // A block body: a function returned from beforeEach would run as its cleanup (and call the mock).
  beforeEach(() => {
    vi.mocked(generateWithFiles).mockReset();
  });

  // The first PDF read loads pdf.js cold, which can take longer than the default 5 s on slow machines.
  it("reads the text of a PDF, without page markers", async () => {
    const doc = await readDocument(pdf([["Dear Mr Finch,", "I am writing to propose a youth council."], ["Phrasal verbs: carry out, bring about."]]));
    expect(doc).toEqual({
      name: "notes.pdf",
      text: "Dear Mr Finch,\nI am writing to propose a youth council.\n\nPhrasal verbs: carry out, bring about.",
    });
    expect(generateWithFiles).not.toHaveBeenCalled();
  }, 30_000);

  it("asks the AI to read a scanned PDF (no text layer)", async () => {
    vi.mocked(generateWithFiles).mockResolvedValue({ text: "Handwritten notes about the environment and climate change." });
    const doc = await readDocument(pdf([[""]]));
    expect(doc?.text).toBe("Handwritten notes about the environment and climate change.");
    const sent = vi.mocked(generateWithFiles).mock.calls[0][1][0];
    expect(sent.mimeType).toBe("application/pdf");
    // The PDF itself, not an emptied buffer (pdf.js may take over the one it reads).
    expect(Buffer.from(sent.data, "base64").subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("gives up on a scan the AI can't read", async () => {
    vi.mocked(generateWithFiles).mockResolvedValue({ nope: true });
    expect(await readDocument(pdf([[""]]))).toBeNull();
  });

  it("gives up when the AI fails on a scan", async () => {
    vi.mocked(generateWithFiles).mockImplementation(async () => {
      throw new Error("quota");
    });
    expect(await readDocument(pdf([[""]]))).toBeNull();
  });

  it("reads a Word document", async () => {
    const doc = await readDocument(docx("<w:document><w:body><w:p><w:r><w:t>Dear Sir,</w:t></w:r></w:p><w:p><w:r><w:t>I am writing.</w:t></w:r></w:p></w:body></w:document>"));
    expect(doc).toEqual({ name: "essay.docx", text: "Dear Sir,\nI am writing." });
  });

  it("reads plain text and cuts very long documents", async () => {
    const long = new File(["word ".repeat(MAX_DOCUMENT_CHARS)], "long.txt", { type: "text/plain" });
    const doc = await readDocument(long);
    expect(doc?.truncated).toBe(true);
    expect(doc!.text.length).toBeLessThanOrEqual(MAX_DOCUMENT_CHARS);
  });

  it("returns null for damaged, empty or unsupported files", async () => {
    expect(await readDocument(new File(["not a zip"], "broken.docx", { type: DOCX }))).toBeNull();
    expect(await readDocument(docx("<x/>", "word/other.xml"))).toBeNull();
    expect(await readDocument(new File(["   "], "empty.txt", { type: "text/plain" }))).toBeNull();
    expect(await readDocument(new File(["x"], "old.doc", { type: "application/msword" }))).toBeNull();
  });
});
