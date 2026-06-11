# Document Parsing Quality Validation (Phase 0 Task 8)

## Scope

This validation checks whether Markdown, TXT, PDF, and Word (`.docx`) parsing quality is sufficient to support first-version document import and reliable `DocumentChunk` generation for the AI Mind Map Workbench.

The validation is intentionally local and conservative:

- No packages were installed.
- Results below are based only on tools/libraries available in the current environment.
- Formats or parser libraries not available locally are marked as pending instead of being assumed.

## Fixtures

Fixtures were created under `docs/superpowers/validation/fixtures/document-parsing/`:

| File | Purpose |
| --- | --- |
| `sample.md` | Markdown headings, paragraphs, list items, inline markup, and pipe table. |
| `sample.txt` | Plain text paragraphs, numbered section labels, line references, and table-like pipe-delimited rows. |
| `sample.pdf` | Minimal one-page PDF generated locally for `pdftotext` smoke validation. |
| `sample.docx` | Minimal OOXML `.docx` generated locally with heading styles, paragraphs, and a table. |

The PDF and DOCX fixtures are deliberately minimal smoke fixtures, not production-quality coverage for real-world scanned PDFs, complex PDFs, comments, footnotes, floating objects, merged table cells, or embedded media.

## Environment checks and commands run

Working directory: `E:/MYWORK`

```bash
pwd
node --version
pnpm --version
python --version
command -v pdftotext
command -v pandoc
```

Observed results:

```text
/e/MYWORK
node: v24.16.0
pnpm: 9.0.0
python: Python 3.14.0
pdftotext: /mingw64/bin/pdftotext
pandoc: missing
```

Additional local parser/library availability checks:

```bash
python - <<'PY'
import importlib.util
mods=['docx','fitz','pdfminer','pypdf','PyPDF2']
for m in mods:
    print(f'{m}:', 'available' if importlib.util.find_spec(m) else 'missing')
PY

node - <<'JS'
for (const m of ['mammoth','pdf-parse','pdfjs-dist','marked','remark']) {
  try { console.log(`${m}: available at ${require.resolve(m)}`) }
  catch { console.log(`${m}: missing`) }
}
JS
```

Observed results:

```text
Python packages:
- docx: missing
- fitz / PyMuPDF: missing
- pdfminer: missing
- pypdf: missing
- PyPDF2: missing

Node packages:
- mammoth: missing
- pdf-parse: missing
- pdfjs-dist: missing
- marked: missing
- remark: missing

Other tools:
- unzip: available
- libreoffice / soffice: missing
- mutool: missing
- qpdf: missing
```

Fixture generation/parsing used Python standard library, `pdftotext`, and `unzip` only.

## Actual validation results

### Markdown fixture

Simple local parser behavior checked:

- Detected headings:
  - line 1, level 1: `Project Alpha Knowledge Map`
  - line 5, level 2: `Goals`
  - line 10, level 3: `Import Rules`
  - line 19, level 2: `Risks`
- Detected 4 pipe-table rows, including header and delimiter row.
- Detected paragraph candidates with line numbers:
  - line 3: intro paragraph
  - line 12: import rules paragraph
  - line 21: risks paragraph

Assessment:

- Heading hierarchy is reliable for CommonMark-style `#` headings.
- Body extraction is reliable for paragraphs and list text with a first-version custom parser or a Markdown AST parser.
- Paragraph/line positioning is reliable enough for `SourceRef` using file path + heading path + line range.
- Tables are detectable in simple pipe-table form; exact cell spans are not applicable to Markdown pipe tables.

### TXT fixture

Simple local parser behavior checked:

- Total lines: 13.
- Non-empty lines: 10.
- Table-like pipe-delimited rows detected at lines 8-10:
  - `Field | Meaning | Required`
  - `title | Source title | yes`
  - `source_ref | File plus line reference | yes`

Assessment:

- Body extraction is reliable as raw text grouped by blank-line paragraph blocks.
- Heading hierarchy is heuristic only. Numbered labels such as `1. Overview` can be treated as section markers with low/medium confidence, not as guaranteed semantic headings.
- Positioning is reliable at line-range level.
- Tables can be detected heuristically for repeated delimiter rows, but should remain best-effort.

### PDF fixture

Available parser/tool: `pdftotext` only. No TS or Python PDF parsing libraries were installed.

Command:

```bash
pdftotext docs/superpowers/validation/fixtures/document-parsing/sample.pdf -
```

Observed output:

```text
Project Alpha PDF Sample
Intro paragraph on page 1 for pdftotext validation. Field | Meaning | Required title | Source title | yes source_ref | Page reference | yes
```

Assessment:

- Text extraction worked for a minimal text-based PDF.
- Page-level reference is possible when the parser/tool exposes page boundaries. This smoke command confirms extraction, not a production page-coordinate model.
- Paragraph boundaries and table structure were not preserved in the minimal test output: table rows collapsed into one line after the paragraph.
- Heading hierarchy is not reliable from plain PDF text alone; it requires font/position metadata or heuristics.
- Scanned/image PDFs were not tested and should be considered unsupported unless OCR is added later.

### Word DOCX fixture

Available parser/tool: Python standard library `zipfile` + XML parsing only. `mammoth`, `python-docx`, LibreOffice, and Pandoc were not installed.

The minimal `.docx` fixture was inspected by reading `word/document.xml`. Observed parsed blocks:

```json
[
  { "type": "p", "style": "Heading1", "text": "Project Alpha Word Sample" },
  { "type": "p", "style": null, "text": "Intro paragraph in DOCX fixture." },
  { "type": "p", "style": "Heading2", "text": "Goals" },
  { "type": "p", "style": null, "text": "Preserve paragraph references and table cells." },
  {
    "type": "table",
    "rows": [
      ["Field", "Meaning", "Required"],
      ["title", "Source title", "yes"],
      ["source_ref", "Paragraph reference", "yes"]
    ]
  },
  { "type": "p", "style": null, "text": "Final paragraph for chunk validation." }
]
```

Assessment:

- Basic DOCX paragraph text, heading style names, and simple table rows are extractable from OOXML.
- This local smoke check does not validate production DOCX behavior for nested tables, merged cells, lists, comments, tracked changes, footnotes, headers/footers, images, or hyperlinks.
- Paragraph positioning can be represented by block index and optional heading path. DOCX has no stable user-visible page number without layout/rendering, so page references should not be promised in first version.

## Per-format evaluation table

| Format | Body extraction | Heading hierarchy | Page / paragraph / table positioning | `DocumentChunk` reliability | First-version status |
| --- | --- | --- | --- | --- | --- |
| Markdown | High for CommonMark subset. | High for ATX `#` headings. | High with line ranges; simple pipe tables detectable. | Reliable. Use heading path + line range + block type. | Accept as reliable first-version import. |
| TXT | High for raw paragraphs. | Low/medium; section labels are heuristic. | High with line ranges; table-like rows heuristic. | Reliable for text chunks; lower confidence for semantic heading/table metadata. | Accept as reliable first-version import with heuristic section detection. |
| PDF | Medium for text-based PDFs in smoke test; unknown for real-world PDFs until TS library validation. | Low without layout/font metadata. | Page-level likely possible; paragraph/table structure weak in smoke test. | Best-effort only; chunk text usable, precise references may be page-level or file-level. | Limited/async import; text PDFs only; scanned PDFs out of scope. |
| Word `.docx` | Medium/high for simple OOXML paragraphs in smoke test; production parser still pending. | Medium/high when heading styles are present. | Paragraph/block index and table row/cell possible; page numbers not stable without layout engine. | Best-effort to reliable for simple documents after validating `mammoth`; confidence must reflect parser signals. | Limited/async import; paragraph-level references, no page guarantees. |

## `DocumentChunk` reliability model

Recommended first-version `DocumentChunk` metadata fields:

- `document_id`
- `chunk_index`
- `content_text`
- `format`: `markdown | txt | pdf | docx`
- `heading_path`: optional array of headings, with confidence
- `source_ref`:
  - Markdown/TXT: `{ file, start_line, end_line, heading_path? }`
  - PDF: `{ file, page?, block_index?, confidence }`
  - DOCX: `{ file, block_index, table_cell_ref?, heading_path?, confidence }`
- `parser_name` and `parser_version`
- `confidence`: `high | medium | low`
- `warnings`: parser-specific lossy conversion notes

Reliability conclusion:

- Markdown and TXT are sufficient to generate reliable `DocumentChunk` records now.
- PDF and Word should generate chunks asynchronously with explicit confidence and warnings. They can support import, but should not be treated as precise citation sources until production parser validation is complete.

## Degradation strategy when precise references are unavailable

Use the most precise available reference, in this order:

1. Exact line range / block range / table cell range.
2. Heading path + paragraph or block index.
3. Page number + approximate text snippet.
4. File-level reference + extracted text snippet hash.
5. File-level reference only, with low confidence and a warning requiring user review.

For user-facing citations, show the confidence and avoid implying exactness. Example labels:

- `sample.md#L10-L17` for Markdown.
- `sample.txt#L8-L10` for TXT.
- `sample.pdf page 1, approximate text match` for PDF.
- `sample.docx block 5, table row 2` for Word.

If extraction loses table structure or paragraph boundaries, preserve original file in object storage and mark generated chunks as `needs_review` before using them as authoritative source evidence.

## Recommended first-version parser choices

Aligned with ADR 0001's TypeScript-first stack:

| Format | First-version recommendation | Notes |
| --- | --- | --- |
| Markdown | TypeScript custom parser for a conservative subset, or `remark` / `unified` after dependency validation. | A small custom parser is enough for headings, paragraphs, lists, fenced code, and pipe tables; AST parser gives better long-term correctness. |
| TXT | TypeScript custom parser. | Group blank-line paragraphs, preserve line ranges, optionally detect simple section labels and pipe tables with low/medium confidence. |
| PDF | Validate `pdf-parse` and/or `pdfjs-dist` in a follow-up before production use. | `pdftotext` smoke test proves local text extraction only. Prefer `pdfjs-dist` if page-level text items and coordinates are needed. |
| DOCX | Validate `mammoth` in a follow-up before production use. | `mammoth` is TS-friendly for semantic HTML/text extraction. If it cannot preserve enough block/table metadata, consider a Python worker. |

Fallback candidates if TypeScript libraries are insufficient:

- PDF: Python worker with PyMuPDF (`fitz`) for page text blocks, coordinates, and stronger reference metadata.
- DOCX: Python worker with `python-docx` for block/table traversal and richer OOXML inspection.

These Python options should remain isolated workers, not the main backend path, consistent with ADR 0001.

## First-version limitations

- Markdown and TXT are the only formats accepted as reliable first-version imports.
- PDF and Word imports should run as asynchronous best-effort jobs.
- PDF support is limited to text-based PDFs; scanned/image-only PDFs require OCR and are out of scope for first version.
- PDF heading hierarchy, paragraph boundaries, and table structure are not guaranteed.
- DOCX page numbers are not guaranteed because `.docx` does not store stable layout pages without a rendering engine.
- DOCX complex structures such as merged cells, nested tables, comments, tracked changes, headers/footers, footnotes, and embedded images are out of first-version reliable scope.
- `SourceRef` must carry confidence. Low-confidence chunks should be reviewable before becoming trusted mind-map evidence.
- The original uploaded file must always be preserved so degraded references can be reprocessed by improved parsers later.

## Conclusion

Phase 0 Task 8 conclusion: **document import is viable for first version with a constrained parser policy**.

- Proceed with reliable Markdown/TXT import using TypeScript parsing and line-range references.
- Allow PDF/DOCX as limited asynchronous imports only after validating TS libraries (`pdf-parse`/`pdfjs-dist`, `mammoth`) against richer fixtures.
- Use confidence-aware `SourceRef` and explicit degradation paths for imprecise formats.
- Keep Python parser workers as fallback candidates if TypeScript libraries cannot meet PDF/DOCX quality needs.
