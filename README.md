<p align="center">
  <img src="public/inkveil.svg" width="56" height="56" alt="">
</p>
<h1 align="center">Inkveil</h1>
<p align="center"><strong>Redact PDFs and images in your browser, even offline.</strong></p>
<p align="center">
  <a href="https://github.com/devshivshankarofficial/inkveil/actions/workflows/check.yml"><img src="https://github.com/devshivshankarofficial/inkveil/actions/workflows/check.yml/badge.svg?branch=main" alt="Build and test status"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/TypeScript-React-3178C6" alt="TypeScript and React"></a>
  <img src="https://img.shields.io/badge/OCR-English%20%2B%20Hindi-e14a18" alt="English and Hindi OCR">
</p>
<p align="center">
  <a href="https://devshivshankarofficial.github.io/inkveil/"><strong>Open live demo ↗</strong></a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#see-the-difference">Before and after</a> ·
  <a href="docs/redaction.md">How it works</a> ·
  <a href="#limits-worth-knowing">Privacy and limits</a>
</p>

A train ticket can reveal a passenger’s name twice, once in print and once inside a QR code. Inkveil helps you find both, cover them, and check what a recipient can still read. Documents stay in your browser. No account or API key is required.

![Inkveil editor showing a fictional flight itinerary with five suggested redactions, including the booking reference and QR code](docs/editor.png)

A black rectangle on a PDF can leave the underlying text available to copy. Inkveil renders the page first, changes the pixels and builds a fresh file from the result. It reopens the export and checks every pixel inside each marked box before offering it for download.

**Always review the visible content.** A successful check tells you that your boxes are opaque. It cannot tell you whether you covered everything you meant to hide.

## Get started

[Try Inkveil in your browser](https://devshivshankarofficial.github.io/inkveil/) with a fictional flight itinerary or train ticket. The first page load includes both OCR models (about 13 MB total).

**Run locally** with Node.js 24 and npm.

```sh
git clone https://github.com/devshivshankarofficial/inkveil.git
cd inkveil
npm ci
npm run dev
```

Open the local URL printed by Vite. To create a portable copy, run `npm run build` and open `release/Inkveil.html` directly. You can also download **Inkveil-offline** from a successful [main branch workflow run](https://github.com/devshivshankarofficial/inkveil/actions/workflows/check.yml?query=branch%3Amain) while the artifact is available. GitHub requires sign-in for artifact downloads.

### Try it in a minute

If you have **Inkveil.html**, save it on your computer and open it in a current desktop browser. The file includes the editor, two fictional samples, fonts, code reader and English and Hindi OCR models. It works with the network disconnected. To build it from this repository, see [Run from source](#run-from-source).

1. Start with the fictional itinerary. Select the name or press **+** in the review list.
2. Look at the QR code. It also contains the passenger name and booking reference. Choose **Redact all** to include the code and the other suggestions.
3. Choose **Preview** and check the page. Use **Export** and **Download PDF** to save the new copy.
4. Open the downloaded file in a PDF reader and inspect it. The original remains unchanged.

To edit your own document, choose **Open file**, drop a file on the editor or paste a screenshot. To clear the session, close the file with **×** or reload the tab. Download any work you want to keep first.

### Check a multi-page export

If you redact only the portrait on the first page of the [sample application](tests/fixtures/profile.pdf), the second page still contains personal details. Choose **Export** and select **Review page 2** to go straight to it. Your existing boxes stay in place.

<p align="center"><img src="docs/export-review.png" alt="Export review flags an untouched second page and offers a shortcut to inspect it" width="360"></p>

The export dialog flags pages with no redactions, remaining suggestions, incomplete scans, uncertain OCR or reader warnings. These reminders do not block the download. A page can legitimately need no redactions. Always inspect the whole document, including pages with no warnings.

## Two ways to find what to hide

**Detected** suggests likely private details across the document. **Page text** lists recognized words or lines on the current page. A zero count under Detected can mean the page contains only ordinary text, that the rules missed a detail, or that the scan did not read it. Always compare the list to the page.

## See the difference

| Suggested areas | Preview after applying boxes |
| --- | --- |
| [![Application with suggested areas outlined](docs/profile.png)](docs/profile.png) | [![Applied boxes cover the portrait and personal details. The review panel lists remaining visible lines.](docs/preview.png)](docs/preview.png) |
| Check that outlines surround the answers and reach the last letter of each name. | Scan the edited page again and inspect the lines that remain readable. |

### Applications and certificates

[Try the fictional two-page application](tests/fixtures/profile.pdf) or [open the sample Hindi certificate](tests/fixtures/certificate.pdf). All test data is invented. The application includes a name in a separate column, repeated name parts, relatives, a date of birth in numbers and words, a portrait and a signature image.


- **Form values.** Inspect both the full name and its separate parts. Review every page, including headers and footers. Inkveil also looks for exact repeats of full names and selected identifiers.
- **Certificate details.** Free-form Hindi text can mix names, addresses and other private details in a single paragraph. Inkveil may suggest the whole paragraph as one box. Check its edges and review the document number, QR code, verification link and token separately.
- **Possible photo** and **Possible signature** are image suggestions. They rely on page layout and image geometry. Logos may be highlighted. Handwriting and photos can still be missed.
- **Scan visible text** in **Preview** reads the current page again after the black boxes are applied. Select **+** to cover a remaining line. Exit Preview to undo, resize a box or draw a new one. Repeat the check on each page. OCR can miss text even when it reports no more lines.

### Train tickets and cancellation slips

Choose **Try rail ticket** in the sample editor. The [fictional slip](public/rail-ticket.pdf) has two passengers. The editor suggests both names, both ages, both gender entries, two coach and berth entries, the PNR, the transaction ID and a QR code. Compare the number of highlighted names to the passenger count. **Passenger name area** indicates that other cells suggest a row but the name could not be read. Check the box against the original before applying it. Check the route, dates, pickup points, phone numbers and other details you may want to hide as well.

![Inkveil identifies two passengers in a fictional rail cancellation slip, along with the PNR, transaction ID and QR code](docs/rail.png)

### Scans, screenshots and illustrated pages

Inkveil starts a local bilingual OCR pass when a PDF has signs of broken text encoding or a searchable footer over a scanned page. You can stop the scan and continue editing. Check incomplete pages manually.

1. Choose **Scan text**. Select **This page**, **Pages without text** or **All pages**. Use **All pages** for mixed documents where a page might have a text header and an image of the main content.
2. Choose **English** or **हिन्दी + English**. **Stop scan** keeps completed pages. A page counts as having text as soon as any words are available, even after a partial scan.
3. Use **Page text** to select lines or individual words. For small print or a missed speech bubble, choose **Rescan → Select an area → Choose area** and drag tightly around the text. This runs OCR without adding a black box.
4. Use **Draw box** for anything the scan missed. Review the result in **Preview** before exporting.

## What it can do

- Search across pages for a name, street, reference number or other text. Search ignores case, can match across adjacent lines in a column and finds long numbers with or without printed separators. Each match covers whole words, including punctuation.
- Review suggestions for printed email addresses, phone numbers, payment-card patterns, US Social Security number patterns and common English field labels. Scan for QR codes and barcodes without following the encoded links.
- Scan images on your device while preserving native PDF text and existing redaction boxes. Low-confidence OCR words are counted in the **Page text** view.
- Draw, move, resize and delete boxes. Undo a batch of edits in one step. The **Redacted** list lets you find each box again.
- Export a PDF as an image-only PDF or a PNG/JPEG as an opaque PNG. The download uses a generic name to avoid exposing the original filename.

| Shortcut | Action |
| --- | --- |
| V / H / R | Select, pan or draw a box |
| / | Search |
| P | Enter or leave preview |
| + / − / 0 | Zoom in, zoom out or fit the page |
| ← / → | Previous or next page |
| Delete | Remove a selected box |
| Ctrl or ⌘ + Z | Undo. Hold Shift to redo |
| ? | Open help |

## Build for distribution

Use Node.js 24 and npm. The application is TypeScript, React and Vite. All runtime processing happens in the browser.

```sh
npm run build
npm run preview
```

The build produces two editions.

| Path | How to use it |
| --- | --- |
| `release/Inkveil.html` | Open the file directly in a browser. No server is required. |
| `dist/` | Serve the entire directory at the root of a dedicated origin. Serve `.mjs` as JavaScript and `.wasm` as WebAssembly. |

The build scripts copy dependencies from the locked npm install. Keep the files in `dist/vendor/` with the web edition. The standalone packager embeds the same resources, limits connections to browser blobs and includes the script hash in its content security policy. The privacy panel includes third-party notices.

## Verify a change

```sh
npx playwright install chromium firefox
npm run check
```

The check runs formatting, Node tests, TypeScript, both builds and Playwright. Use `npm test` for the fast unit suite. To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable. The offline tests use Playwright’s Firefox with network access disabled.

The tests cover overlapping boxes, edge pixels, rotated text, undo history, search, PDF structure, image transparency, OCR, mobile widths and common accessibility issues. The browser suite exercises a native rail PDF and a scan of it, a bilingual label with a numeric PNR, two illustrated pages, a multi-page application, a scanned form and a Hindi certificate with a fragmented text layer. It also checks that preview OCR can find an overlooked line without showing a covered email. It downloads exports and independently inflates PDF image streams to inspect the pixels. Test traces can contain screenshots and document content. Use fictional inputs.

If you have Poppler installed, these commands provide an additional check on a downloaded sample.

```sh
pdftotext redacted.pdf -
pdfimages -list redacted.pdf
pdftoppm -png -scale-to 1200 redacted.pdf review
```

Expect no extracted text and one RGB image per page. Check the rendered pages visually. An empty text layer alone says nothing about the visibility of details in an image.

## Limits worth knowing

- Detection is a starting point. Inspect every page at a readable zoom. Cover faces, handwriting, signatures, form values, unrecognized codes and any digits printed beside a barcode. Leave extra margin around text. Box placement can be approximate with unusual fonts, text directions or layouts.
- A new PDF loses selectable text, accessibility tags, hyperlinks, live form fields and digital signatures. Visible form values and annotations may still appear as pixels. Keep the original when those features matter.
- Open one unlocked PDF, JPEG or PNG up to 40 MiB at a time. PDFs are limited to 30 pages and 95 million total rendered pixels. Images are limited to 20 megapixels and 8,192 pixels per side. Large documents can exhaust browser memory. Dynamic XFA forms and password-protected files are unsupported.
- The editor keeps its session in memory. A hosted copy requests application assets from its server. For confidential work, use a trusted offline build in a browser without untrusted extensions. The app cannot control device backups, clipboard history, downloaded copies or browser extensions.
- OCR needs a modern browser with WebAssembly SIMD support. Stylized lettering, low resolution and inaccurate embedded text can defeat recognition. A number may be misread even when a box appears in the right place. A missing header, shifted column or continued table can cause missed passenger rows.
- Inkveil has not undergone an independent security audit or regulatory certification.

Read [How redaction works](docs/redaction.md) for the data flow, assumptions and contributor notes.


## Report a detection problem

Use a fictional example when [reporting an issue](https://github.com/devshivshankarofficial/inkveil/issues/new). Include the browser version, file type, language, and whether you used **Scan text**. Describe what the editor missed or covered incorrectly. Keep real documents, identifiers, screenshots of private data and browser traces out of public issues.

## Publishing GitHub Pages

Every merge to `main` runs the full test suite. A separate publish job copies the tested standalone HTML to `gh-pages`, requests a Pages build when the live copy differs, and checks the served bytes against the artifact. Pull requests run checks without publishing. The Pages source is the root of `gh-pages`.

To retry a release, select **Actions → Check Inkveil → Run workflow** on `main`. If the live check fails, inspect the Pages build and the publish job before sharing the new version.
