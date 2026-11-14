# Tesseract Language Data

This directory holds **plain (uncompressed) `.traineddata` files** for Tesseract.js v7.

## Required files

| File               | Language | Size (approx) |
|--------------------|----------|---------------|
| `eng.traineddata`  | English  | ~4 MB         |
| `hin.traineddata`  | Hindi (Devanagari) | ~1.1 MB |
| `ara.traineddata`  | Arabic   | ~1.4 MB       |

## Where to download

Download the **LSTM fast** or **best** models from the official Tesseract repo:

```
https://github.com/tesseract-ocr/tessdata_fast
```

Direct links:
- https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata
- https://github.com/tesseract-ocr/tessdata_fast/raw/main/hin.traineddata
- https://github.com/tesseract-ocr/tessdata_fast/raw/main/ara.traineddata

> [!IMPORTANT]
> Files **must be plain (uncompressed)** `.traineddata` — do **not** use `.traineddata.gz`.
> The OCR engine is configured with `gzip: false` and expects uncompressed data.

## Configuration

`src/ocr/ocrEngine.ts` creates the Tesseract worker with:

```ts
createWorker(lang, OEM.LSTM_ONLY, {
  langPath: `${window.location.origin}/tessdata`,
  gzip: false,       // plain .traineddata files
  cacheMethod: 'none', // no IndexedDB caching; always served from /tessdata
});
```

This means no network requests go to any external host at runtime — all language
data is served from the local dev server or build output.

