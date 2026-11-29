import path from 'path';
import CFB from 'cfb';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { extractText as extractPdfText } from 'unpdf';
import WordExtractor from 'word-extractor';

export type SupportedExtension = '.pdf' | '.doc' | '.docx' | '.ppt' | '.pptx';

export const SUPPORTED_EXTENSIONS: SupportedExtension[] = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
];

export const MAX_UPLOAD_SIZE_MB = Math.max(
  1,
  Math.min(50, Number(process.env.MAX_UPLOAD_SIZE_MB) || 10)
);
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;
export const MAX_EXTRACTED_CHARS = 40000;

const ALLOWED_MIMES_BY_EXT: Record<SupportedExtension, Set<string>> = {
  '.pdf': new Set(['application/pdf', 'application/x-pdf', 'application/octet-stream']),
  '.docx': new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ]),
  '.doc': new Set([
    'application/msword',
    'application/vnd.ms-word',
    'application/x-msword',
    'application/octet-stream',
  ]),
  '.pptx': new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/octet-stream',
  ]),
  '.ppt': new Set([
    'application/vnd.ms-powerpoint',
    'application/mspowerpoint',
    'application/powerpoint',
    'application/x-mspowerpoint',
    'application/octet-stream',
  ]),
};

export interface DocumentExtractionResult {
  fileName: string;
  fileSize: number;
  extension: SupportedExtension;
  extractedText: string;
  charCount: number;
  wordCount: number;
  unitLabel: string;
  unitCount?: number;
  wasTruncated: boolean;
  originalCharCount: number;
}

export class DocumentExtractionError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'DOCUMENT_EXTRACTION_ERROR') {
    super(message);
    this.name = 'DocumentExtractionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function hasPrefix(buffer: Buffer, bytes: number[]): boolean {
  if (buffer.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (buffer[i] !== bytes[i]) return false;
  }
  return true;
}

function isZipSignature(buffer: Buffer): boolean {
  return (
    hasPrefix(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    hasPrefix(buffer, [0x50, 0x4b, 0x05, 0x06])
  );
}

function isOle2Signature(buffer: Buffer): boolean {
  return hasPrefix(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function countAlphaNum(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]/gu);
  return matches ? matches.length : 0;
}

function htmlToStructuredText(html: string): string {
  const withBreaks = html
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<h[1-6][^>]*>/gi, '\n\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<t[dh][^>]*>/gi, ' ')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '');
  return normalizeExtractedText(decodeXmlEntities(withBreaks));
}

async function extractFromPdf(buffer: Buffer): Promise<{ text: string; pages: number }> {
  if (!hasPrefix(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    throw new DocumentExtractionError(
      'This file does not appear to be a valid PDF document (invalid PDF header).',
      400,
      'CORRUPTED_PDF'
    );
  }

  try {
    const result = await extractPdfText(new Uint8Array(buffer), { mergePages: false });
    const pageTexts = Array.isArray(result.text)
      ? result.text
      : [String(result.text || '')];
    const totalPages = result.totalPages || pageTexts.length;

    const formattedPages = pageTexts
      .map((pageText, index) => {
        const cleaned = normalizeExtractedText(pageText);
        if (!cleaned) return '';
        return totalPages > 1 ? `Page ${index + 1}\n${cleaned}` : cleaned;
      })
      .filter(Boolean);

    const combined = normalizeExtractedText(formattedPages.join('\n\n'));
    if (totalPages > 0 && countAlphaNum(combined) < 20) {
      throw new DocumentExtractionError(
        'This PDF appears to be a scanned or image-only document without selectable text. OCR is not enabled for scanned PDFs—please upload a text-based PDF, DOCX, PPTX, or paste your notes directly.',
        422,
        'SCANNED_PDF_UNSUPPORTED'
      );
    }

    return { text: combined, pages: totalPages };
  } catch (err) {
    if (err instanceof DocumentExtractionError) throw err;
    throw new DocumentExtractionError(
      'Unable to read this PDF file. It may be password-protected or corrupted.',
      422,
      'CORRUPTED_PDF'
    );
  }
}

async function extractFromDocx(buffer: Buffer): Promise<{ text: string }> {
  if (!isZipSignature(buffer)) {
    throw new DocumentExtractionError(
      'This file does not appear to be a valid .docx document.',
      400,
      'CORRUPTED_DOCX'
    );
  }

  try {
    const htmlResult = await mammoth.convertToHtml({ buffer });
    const structured = htmlToStructuredText(htmlResult.value || '');
    if (countAlphaNum(structured) >= 5) {
      return { text: structured };
    }
    const rawResult = await mammoth.extractRawText({ buffer });
    return { text: normalizeExtractedText(rawResult.value || '') };
  } catch {
    throw new DocumentExtractionError(
      'Could not extract text from this .docx file. It may be corrupted or encrypted.',
      422,
      'CORRUPTED_DOCX'
    );
  }
}

async function extractFromDoc(buffer: Buffer): Promise<{ text: string }> {
  if (!isOle2Signature(buffer)) {
    // Some .doc files are actually plain text or RTF
    const head = buffer.subarray(0, 64).toString('utf8');
    if (head.includes('{\\rtf')) {
      throw new DocumentExtractionError(
        'This .doc file is saved in Rich Text Format (RTF). Please save it as .docx or .pdf and upload again.',
        422,
        'UNSUPPORTED_RTF_DOC'
      );
    }
    throw new DocumentExtractionError(
      'This file does not appear to be a valid Word .doc document.',
      400,
      'CORRUPTED_DOC'
    );
  }

  try {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    const parts = [doc.getHeaders({ includeFooters: false }), doc.getBody(), doc.getFootnotes()]
      .map((p) => (typeof p === 'string' ? p.trim() : ''))
      .filter(Boolean);
    return { text: normalizeExtractedText(parts.join('\n\n')) };
  } catch {
    throw new DocumentExtractionError(
      'Could not extract text from this legacy .doc file. Try saving it as .docx or .pdf.',
      422,
      'CORRUPTED_DOC'
    );
  }
}

function parseDrawingXmlParagraphs(xml: string): string[] {
  const paragraphs: string[] = [];
  const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pContent = pMatch[1];
    const texts: string[] = [];
    const tRegex = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(pContent)) !== null) {
      const decoded = decodeXmlEntities(tMatch[1]);
      if (decoded) texts.push(decoded);
    }
    const line = texts.join('').replace(/\s+/g, ' ').trim();
    if (line) {
      paragraphs.push(line);
    }
  }
  return paragraphs;
}

async function extractFromPptx(buffer: Buffer): Promise<{ text: string; slides: number }> {
  if (!isZipSignature(buffer)) {
    throw new DocumentExtractionError(
      'This file does not appear to be a valid .pptx presentation.',
      400,
      'CORRUPTED_PPTX'
    );
  }

  try {
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.keys(zip.files)
      .map((name) => {
        const match = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
        return match ? { name, num: Number(match[1]) } : null;
      })
      .filter((entry): entry is { name: string; num: number } => entry !== null)
      .sort((a, b) => a.num - b.num);

    if (slideEntries.length === 0) {
      throw new DocumentExtractionError(
        'No slides were found inside this .pptx file.',
        422,
        'EMPTY_PPTX'
      );
    }

    const slideBlocks: string[] = [];
    for (const slide of slideEntries) {
      const xml = await zip.files[slide.name].async('string');
      const slideParagraphs = parseDrawingXmlParagraphs(xml);

      const noteName = `ppt/notesSlides/notesSlide${slide.num}.xml`;
      let noteParagraphs: string[] = [];
      if (zip.files[noteName]) {
        const noteXml = await zip.files[noteName].async('string');
        noteParagraphs = parseDrawingXmlParagraphs(noteXml).filter(
          (line) => !/^\d+$/.test(line)
        );
      }

      if (slideParagraphs.length > 0 || noteParagraphs.length > 0) {
        const lines = [`Slide ${slide.num}:`, ...slideParagraphs];
        if (noteParagraphs.length > 0) {
          lines.push(`Speaker Notes: ${noteParagraphs.join(' ')}`);
        }
        slideBlocks.push(lines.join('\n'));
      }
    }

    return {
      text: normalizeExtractedText(slideBlocks.join('\n\n')),
      slides: slideEntries.length,
    };
  } catch (err) {
    if (err instanceof DocumentExtractionError) throw err;
    throw new DocumentExtractionError(
      'Could not extract text from this .pptx file. It may be corrupted or encrypted.',
      422,
      'CORRUPTED_PPTX'
    );
  }
}

function extractPptBinaryTextAtoms(buf: Buffer, start: number, end: number, out: string[]): void {
  let offset = start;
  while (offset + 8 <= end) {
    const verInst = buf.readUInt16LE(offset);
    const recVer = verInst & 0x0f;
    const recType = buf.readUInt16LE(offset + 2);
    const recLen = buf.readUInt32LE(offset + 4);
    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + recLen;

    if (payloadEnd > end || recLen > 50 * 1024 * 1024) {
      break;
    }

    if (recVer === 0x0f) {
      // Container record: recurse into children
      extractPptBinaryTextAtoms(buf, payloadStart, payloadEnd, out);
    } else if (recType === 0x0fa0 && recLen >= 2) {
      // TextCharsAtom (UTF-16LE)
      const str = buf
        .subarray(payloadStart, payloadEnd)
        .toString('utf16le')
        .replace(/[\r\v]/g, '\n')
        .trim();
      if (str && countAlphaNum(str) > 0) {
        out.push(str);
      }
    } else if (recType === 0x0fa8 && recLen >= 1) {
      // TextBytesAtom (Latin-1 / CP1252)
      const str = buf
        .subarray(payloadStart, payloadEnd)
        .toString('latin1')
        .replace(/[\r\v]/g, '\n')
        .trim();
      if (str && countAlphaNum(str) > 0) {
        out.push(str);
      }
    }

    offset = payloadEnd;
  }
}

async function extractFromPpt(buffer: Buffer): Promise<{ text: string }> {
  if (!isOle2Signature(buffer)) {
    throw new DocumentExtractionError(
      'This file does not appear to be a valid PowerPoint .ppt file.',
      400,
      'CORRUPTED_PPT'
    );
  }

  try {
    const cfb = CFB.read(buffer, { type: 'buffer' });
    const entry = CFB.find(cfb, '/PowerPoint Document') || CFB.find(cfb, 'PowerPoint Document');
    if (!entry || !entry.content) {
      throw new DocumentExtractionError(
        'Could not locate PowerPoint slide stream inside this .ppt file. Try saving it as .pptx or .pdf.',
        422,
        'CORRUPTED_PPT'
      );
    }

    const streamBuf = Buffer.from(entry.content as Uint8Array);
    const rawStrings: string[] = [];
    extractPptBinaryTextAtoms(streamBuf, 0, streamBuf.length, rawStrings);

    // Deduplicate consecutive identical master/placeholder strings
    const uniqueLines: string[] = [];
    const seen = new Set<string>();
    for (const s of rawStrings) {
      const cleaned = s.replace(/\s+/g, ' ').trim();
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      uniqueLines.push(s);
    }

    return { text: normalizeExtractedText(uniqueLines.join('\n\n')) };
  } catch (err) {
    if (err instanceof DocumentExtractionError) throw err;
    throw new DocumentExtractionError(
      'Could not extract text from this legacy .ppt file. Please convert it to .pptx or .pdf and upload again.',
      422,
      'CORRUPTED_PPT'
    );
  }
}

export async function extractDocumentText(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
}): Promise<DocumentExtractionResult> {
  const { buffer, originalName, mimeType } = params;
  const safeName = path.basename(originalName || 'document');
  const ext = path.extname(safeName).toLowerCase() as SupportedExtension;

  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new DocumentExtractionError(
      `Unsupported file format "${ext || 'unknown'}". Please upload a PDF (.pdf), Word (.doc, .docx), or PowerPoint (.ppt, .pptx) file.`,
      400,
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  const normalizedMime = (mimeType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
  const allowedMimes = ALLOWED_MIMES_BY_EXT[ext];
  if (normalizedMime && !allowedMimes.has(normalizedMime)) {
    throw new DocumentExtractionError(
      `File MIME type "${normalizedMime}" does not match the ${ext} extension.`,
      400,
      'INVALID_MIME_TYPE'
    );
  }

  if (!buffer || buffer.length === 0) {
    throw new DocumentExtractionError(
      'The uploaded file is empty (0 bytes). Please select a valid study document.',
      400,
      'EMPTY_FILE'
    );
  }

  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    throw new DocumentExtractionError(
      `File size exceeds the ${MAX_UPLOAD_SIZE_MB} MB limit. Please upload a smaller file or split your notes.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  let extracted = '';
  let unitLabel = 'section';
  let unitCount: number | undefined;

  switch (ext) {
    case '.pdf': {
      const res = await extractFromPdf(buffer);
      extracted = res.text;
      unitLabel = 'page';
      unitCount = res.pages;
      break;
    }
    case '.docx': {
      const res = await extractFromDocx(buffer);
      extracted = res.text;
      unitLabel = 'document';
      break;
    }
    case '.doc': {
      const res = await extractFromDoc(buffer);
      extracted = res.text;
      unitLabel = 'document';
      break;
    }
    case '.pptx': {
      const res = await extractFromPptx(buffer);
      extracted = res.text;
      unitLabel = 'slide';
      unitCount = res.slides;
      break;
    }
    case '.ppt': {
      const res = await extractFromPpt(buffer);
      extracted = res.text;
      unitLabel = 'presentation';
      break;
    }
  }

  if (!extracted || countAlphaNum(extracted) < 15) {
    throw new DocumentExtractionError(
      `No readable study text could be extracted from "${safeName}". The file may be empty, image-only, or contain no text content.`,
      422,
      'NO_READABLE_TEXT'
    );
  }

  const originalCharCount = extracted.length;
  const wasTruncated = originalCharCount > MAX_EXTRACTED_CHARS;
  const finalText = wasTruncated
    ? extracted.slice(0, MAX_EXTRACTED_CHARS).trim()
    : extracted;
  const wordCount = finalText ? finalText.split(/\s+/).length : 0;

  return {
    fileName: safeName,
    fileSize: buffer.length,
    extension: ext,
    extractedText: finalText,
    charCount: finalText.length,
    wordCount,
    unitLabel,
    unitCount,
    wasTruncated,
    originalCharCount,
  };
}
