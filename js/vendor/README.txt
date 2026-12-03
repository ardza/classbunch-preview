Third-party code, bundled so nothing is loaded from the internet (used only by /classroom-tools/document/):
- pdf.min.js, pdf.worker.min.js: PDF.js 6.5.438 "legacy" build (Mozilla, includes polyfills for older browsers), Apache License 2.0, see LICENSE-pdfjs.txt. (Renamed from .mjs so every web server sends a JavaScript MIME type.)
- mammoth.browser.min.js: Mammoth 1.13.0 (Michael Williamson), BSD 2-Clause, see LICENSE-mammoth.txt; its bundled libraries (JSZip, underscore, xmldom, etc.) are MIT/BSD/ISC-style licensed.
They are loaded only when a PDF or .docx file is opened.
