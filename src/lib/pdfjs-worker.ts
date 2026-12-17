import * as pdfjsLib from "pdfjs-dist";
// Worker shipped by the installed pdfjs-dist package, bundled by Vite.
// Guarantees the worker version always matches the API version — no CDN at runtime.
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export { pdfjsLib };
