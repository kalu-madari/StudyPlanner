import { pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export const PDF_DOCUMENT_OPTIONS = {
  cMapUrl: new URL('./cmaps/', window.location.href).href,
  cMapPacked: true,
  standardFontDataUrl: new URL('./standard_fonts/', window.location.href).href,
} as const;
