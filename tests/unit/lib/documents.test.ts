import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_BYTES, cleanDocumentText, docxXmlToText, documentError, documentKind } from "@/lib/documents";

describe("documentKind", () => {
  it("knows PDF, Word and text files by type or by extension", () => {
    expect(documentKind("a.bin", "application/pdf")).toBe("pdf");
    expect(documentKind("essay.DOCX", "")).toBe("docx");
    expect(documentKind("notes.txt", "")).toBe("txt");
    expect(documentKind("x", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe("docx");
    // Old Word files and anything else are not supported.
    expect(documentKind("old.doc", "application/msword")).toBeNull();
    expect(documentKind("photo.png", "image/png")).toBeNull();
    expect(documentKind("noext", "")).toBeNull();
  });
});

describe("docxXmlToText", () => {
  it("keeps paragraphs, tabs and line breaks, and decodes entities", () => {
    const xml = `<w:document><w:body>
      <w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>Dear Mr Finch,</w:t></w:r></w:p>
      <w:p><w:r><w:t xml:space="preserve">I am </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>writing</w:t></w:r><w:r><w:tab/><w:t>to you &amp; the &lt;panel&gt; &#8211; &#x2014;</w:t></w:r></w:p>
      <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t><w:br/><w:t>two</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
    </w:body></w:document>`;
    expect(docxXmlToText(xml)).toBe("Dear Mr Finch,\nI am writing\tto you & the <panel> – —\nCell\ntwo\n");
  });

  it("drops unknown entities", () => {
    expect(docxXmlToText("<w:p><w:r><w:t>a&nbsp;b&#xZZ;</w:t></w:r></w:p>")).toBe("a&nbsp;b&#xZZ;\n");
    expect(docxXmlToText("<w:p><w:r><w:t>&quot;q&quot; &apos;s&apos;</w:t></w:r></w:p>")).toBe(`"q" 's'\n`);
  });
});

describe("cleanDocumentText", () => {
  it("removes page markers, control characters and extra blank lines", () => {
    const raw = "Page one.  \r\n\r\n\r\n\r\n-- 1 of 2 --\n\nPage\u0007 two.\n\n-- 2 of 2 --\n\n";
    expect(cleanDocumentText(raw)).toEqual({ text: "Page one.\n\nPage two.", truncated: false });
  });

  it("cuts long documents", () => {
    expect(cleanDocumentText("abcdef  ghij", 8)).toEqual({ text: "abcdef", truncated: true });
  });
});

describe("documentError", () => {
  const f = (name: string, size = 100, type = "") => ({ name, size, type });
  it("checks count, type and size", () => {
    expect(documentError([])).toBeNull();
    expect(documentError([f("a.pdf"), f("b.docx")])).toBeNull();
    expect(documentError([f("a.pdf"), f("b.pdf"), f("c.pdf")])).toBe("count");
    expect(documentError([f("a.doc")])).toBe("type");
    expect(documentError([f("a.pdf", MAX_DOCUMENT_BYTES + 1)])).toBe("size");
  });
});
