# NutriSense AI - Clinical Dietary Intelligence Frontend

NutriSense AI is an intelligent clinical nutrition and packaged food label analysis frontend. It processes physical food packages in-browser, analyzes clinical ingredient biomarkers, and evaluates suitability against personalized metabolic guardrails.

---

## In-Browser OCR & Language Models (Tesseract.js)

NutriSense AI performs optical character recognition (OCR) entirely inside client-side Web Workers using [Tesseract.js](https://github.com/naptha/tesseract.js), ensuring zero UI blocking during image processing and text extraction.

### Supported Languages & Scripts
- **English (`eng`)**: Latin script for standard nutritional and ingredient panels.
- **Hindi (`hin`)**: Devanagari script (`U+0900` - `U+097F`).
- **Arabic (`ara`)**: Arabic script (`U+0600` - `U+06FF`).
- **Mixed Bilingual**: Automatic script counting triggers combined models `eng+hin` or `eng+ara` for bilingual packaging.

### Offline Traineddata Hosting
To enable full offline capabilities and rapid loading, language data files are hosted locally under `/public/tessdata/`:

- `public/tessdata/eng.traineddata.gz` (~1.9 MB)
- `public/tessdata/hin.traineddata.gz` (~920 KB)
- `public/tessdata/ara.traineddata.gz` (~725 KB)

The OCR engine initializes with `langPath: '/tessdata'` (or `window.location.origin + '/tessdata'`), which serves files directly from the Vite static public root without querying external networks.

### Where to Download Traineddata Files
If you need to update or manually re-download the traineddata assets:

1. **Official Naptha Fast 4.0.0 CDN (Recommended)**:
   - English: [https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz](https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz)
   - Hindi: [https://tessdata.projectnaptha.com/4.0.0_fast/hin.traineddata.gz](https://tessdata.projectnaptha.com/4.0.0_fast/hin.traineddata.gz)
   - Arabic: [https://tessdata.projectnaptha.com/4.0.0_fast/ara.traineddata.gz](https://tessdata.projectnaptha.com/4.0.0_fast/ara.traineddata.gz)

2. **Official Tesseract OCR Repository**:
   - [tesseract-ocr/tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast)
   - [tesseract-ocr/tessdata_best](https://github.com/tesseract-ocr/tessdata_best)

Download the files directly into your project root's `public/tessdata/` directory using `curl`:
```bash
curl -L -o public/tessdata/eng.traineddata.gz https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz
curl -L -o public/tessdata/hin.traineddata.gz https://tessdata.projectnaptha.com/4.0.0_fast/hin.traineddata.gz
curl -L -o public/tessdata/ara.traineddata.gz https://tessdata.projectnaptha.com/4.0.0_fast/ara.traineddata.gz
```

---

## OCR Architecture

- **Canvas Preprocessing (`src/ocr/preprocess.ts`)**: Downscales oversized images preserving aspect ratio, converts pixels to luminance grayscale via Rec. 601 (`0.299R + 0.587G + 0.114B`), applies contrast boosting, and supports optional Otsu binarization.
- **Language Detection & Two-Pass OCR (`src/ocr/ocrEngine.ts`)**:
  1. Downscaled quick first pass across candidate models.
  2. Unicode range analysis to determine script density (Devanagari, Arabic, Latin).
  3. Dynamic selection of `eng+hin`, `eng+ara`, `hin`, `ara`, or `eng`.
  4. Second high-resolution full extraction pass returning `{ rawText, words, detectedLanguage, overallConfidence }`.
- **Strict Typed Errors (`src/ocr/errors.ts`)**:
  - `UnreadableImageError`: Triggered on invalid formats, corrupt files, or 0x0 canvases.
  - `WorkerFailureError`: Triggered on Web Worker crashes or fatal execution aborts.
  - `LanguageDataNotFoundError`: Triggered when traineddata files are inaccessible or missing from `langPath`.

