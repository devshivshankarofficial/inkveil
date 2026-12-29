# How redaction works

Inkveil uses a page image as the reference for all edits. The original file, the search index and the downloaded file have different lifetimes.

## 1. Read once

[document.ts](../src/core/document.ts) loads a PDF from a byte buffer with PDF.js. Each page is rendered on white at a target of 180 dpi. Large pages are scaled down to roughly 12 million pixels or 8,192 pixels per side. A JPEG or PNG is decoded at its original dimensions with orientation applied and transparency composited on white.

The editor stores the resulting PNG blobs in memory. The original PDF loading task is destroyed after import. The editor displays the same PNGs used to produce the export. Every rectangle is stored in oriented raster pixels. Zoom and pan affect the view only.

## 2. Suggest areas

[text.ts](../src/core/text.ts) groups words by baseline and gap. For PDF text, run width comes from PDF.js and individual advances are estimated using browser font metrics. Quarter-turn rotations are normalized before grouping. Search can cross neighboring lines that overlap horizontally. It creates one box per matched line and can compare a string of digits with a number printed in groups. Page text shows unmarked words or groups of words, even when no privacy rule matched.

[detect.ts](../src/core/detect.ts) gives labels such as PNR, transaction ID and ticket number priority over generic digit patterns. [passengers.ts](../src/core/passengers.ts) uses visual rows and header positions to find successive passenger names, ages, gender entries and coach or berth details. A service heading such as “Train No. / Name” can split across text runs. The detector checks its neighbors before suggesting a passenger. Numeric patterns without clear context may be labeled as references. A checksum can only screen for plausible card numbers.

[ocr.ts](../src/core/ocr.ts) runs one local Tesseract.js worker for a batch of pages. It preserves native words, merges OCR by location, and can revisit a passenger table to find short entries. On sparse pages, [captions.ts](../src/core/captions.ts) looks for enclosed light backgrounds and retries up to six crops. A manually selected crop is padded and scaled, and the OCR result is mapped back to page coordinates. The frozen page image is unchanged. English and mixed English/Hindi OCR are available offline. Recognition and confidence scores can be wrong.

A page with even a single extracted word counts as a page with text. Scanning only pages without text skips pages with partial coverage. Choose all pages to include images alongside embedded text. Stopping an OCR batch preserves completed pages and existing masks.

[fields.ts](../src/core/fields.ts) checks label text, field type and the position of neighboring cells. A field can be inline, across a table row, or below a heading. Written dates require a birth date nearby. [repeated.ts](../src/core/repeated.ts) uses complete normalized tokens from selected references and multi-word names to locate repeats on other pages. It skips single names to reduce unrelated matches.

[certificates.ts](../src/core/certificates.ts) looks for certificate references and verification data. For free-form descriptions, a single suggested area can span several lines. This can hide extra text, so check each block before exporting. [quality.ts](../src/core/quality.ts) detects missing glyphs, split Devanagari runs and signs that a small text layer covers a larger image. The editor attempts local English and Hindi OCR for suspect PDFs, preserves usable native text and lets you stop the scan.

[visuals.ts](../src/core/visuals.ts) uses the three normalized corners recorded by PDF.js to reconstruct embedded image bounds. For a scanned profile, it also examines dense rectangular regions in a small thumbnail. Neither method identifies people. Portraits, signature images, stamps, seals and handwriting require manual review.

A text match expands to a padded rectangle around the intersecting words. A manual rectangle counts as covering a suggestion only if it encloses the entire suggestion on the same page. Several small boxes may still leave a suggestion in the list. ZXing scans page pixels for codes. Only the symbology and location inform the editor. The app never follows a decoded link.

Highlights are suggestions. Only boxes in the edit history are applied. Review the preview at high zoom, especially after resizing or moving a box. Consider whether the surrounding text, length of a box, time, route or other context could still identify someone.

### Check the edited page

[VisibleReview.tsx](../src/components/VisibleReview.tsx) runs on demand in Preview. It first applies the current page’s boxes to a copy of the frozen image, using the export pixel operation. It starts with an empty text index and reads that edited image on the device. A result can cover an entire line in a single edit. OCR on an edited raster is a second opportunity to find mistakes. It cannot certify privacy.

## 3. Replace pixels

[geometry.ts](../src/core/geometry.ts) rounds each edge outwards and clips to the page. [raster.ts](../src/core/raster.ts) rejects invalid dimensions and writes opaque black to every RGBA pixel of each box. Overlapping boxes are safe to apply more than once.

For PNG output, the edited data is written to a new canvas. For PDF output, the writer accepts only dimensions and losslessly compressed RGB rasters. It emits a catalog, a pages tree and three objects for each page. These are the page dictionary, an image XObject and a drawing instruction stream. It has no path to copy over source text, attachments, file history, metadata, fonts or scripts. A visible value in an original form can still be part of the rendered image.

## 4. Check the download

[export.ts](../src/core/export.ts) opens the finished PDF with PDF.js and checks the page count, absence of attachments and form objects, text content and annotations. It renders each page back to its raster dimensions. For PNG output it decodes the new image. Both paths check every pixel in every selected box. Any exception blocks the download. This check assumes a functioning browser, decoder and rendering engine.

The most important manual check is outside those boxes. Inkveil cannot decide what someone must keep private. Review the downloaded copy in a separate viewer before sharing.

## Developing safely

- Keep document bytes, extracted text and queries out of URLs, logs, storage, telemetry and test fixtures. Do not add remote fonts or CDN fallbacks. Use a dedicated origin without unrelated scripts or service workers.
- Reproduce issues with synthetic files. The tests use a fictional form containing metadata, a link, a rotated page and an interactive field. They also include a two-passenger cancellation slip, an image of that slip, a synthetic Hindi label and image-only speech bubbles. Add tests for both content that should disappear and neighboring content that should survive.
- The included PDFs are ready to use. To regenerate them, run `npm ci`, install Python 3.10+ with ReportLab, fonttools, Brotli and PyMuPDF, then run `python3 scripts/sample.py`, `python3 scripts/fixture.py` and `python3 scripts/rail.py` from the project root. Generate the scanned ticket with `pdftoppm -r 180 -singlefile -png public/rail-ticket.pdf tests/fixtures/rail-scan`. The bilingual PNG uses Noto Sans Devanagari on a transparent canvas. The itinerary artwork is drawn from shapes in the sample generator.
- To regenerate the fictional form samples, install Liberation Sans and Noto Sans Devanagari and run `node scripts/forms.mjs` with Playwright Chromium. Then run `pdftoppm -r 165 -singlefile -png tests/fixtures/profile.pdf tests/fixtures/profile-scan`. The test portrait is a geometric drawing. The export checks use known field positions independent of the generated suggestions.
- The [standalone packager](../scripts/standalone.mjs) embeds the compiled application and resources. Check the disconnected Firefox test after updating PDF.js, Tesseract, ZXing, the build tool or worker paths.
