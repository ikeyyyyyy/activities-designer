import type { ChapterAnalysis } from '../types'
import { countWords } from './analyzer'

export interface ParseResult {
  text: string
  fileName: string
  fileType: 'pdf' | 'docx' | 'txt'
  note?: string
  warning?: string
  pages?: number
  wordCount: number
}

async function parsePdf(file: File): Promise<ParseResult> {
  // Load pdf.js lazily so the first paint stays light; the worker URL is
  // resolved by Vite and works on GitHub Pages without extra config.
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pageCount = doc.numPages
  const pages: string[] = []

  for (let i = 1; i <= pageCount; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let pageText = ''
    let lastY: number | null = null
    for (const item of content.items) {
      if (!('str' in item)) continue
      const y = 'transform' in item ? Math.round(item.transform[5]) : null
      // A change of baseline usually means a new line (headings, columns).
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) pageText += '\n'
      pageText += item.str
      if ('hasEOL' in item && item.hasEOL) pageText += '\n'
      lastY = y
    }
    pages.push(pageText.replace(/[ \t]+/g, ' ').trim())
  }
  await doc.destroy()

  const text = pages.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
  const chars = text.replace(/\s/g, '').length
  const perPage = pageCount ? chars / pageCount : chars

  if (chars < 40 || perPage < 25) {
    return {
      text,
      fileName: file.name,
      fileType: 'pdf',
      pages: pageCount,
      wordCount: 0,
      warning:
        '这个 PDF 几乎没有可提取的文字，通常是扫描版或图片版。本工具不会凭空编造内容：请先用 OCR 转成文字后粘贴到下方文本框，或直接上传 DOCX。',
    }
  }

  return {
    text,
    fileName: file.name,
    fileType: 'pdf',
    note: `已解析 PDF（${pageCount} 页）。如果分栏或表格顺序错乱，请在下方手动调整后再生成。`,
    pages: pageCount,
    wordCount: countWords(text),
  }
}

async function parseDocx(file: File): Promise<ParseResult> {
  // The browser build of mammoth is self-contained (no Node fs/path), so it
  // bundles cleanly for static hosting. extractRawText keeps paragraph breaks.
  const mammoth = await import('mammoth/mammoth.browser')
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  const text = result.value.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()

  if (text.length < 40) {
    return {
      text,
      fileName: file.name,
      fileType: 'docx',
      wordCount: 0,
      warning: '这个 DOCX 里几乎没有文字，可能是纯图片排版。请粘贴文本，或换一份文件。',
    }
  }

  return {
    text,
    fileName: file.name,
    fileType: 'docx',
    note: '已解析 Word 文档（图片与文本框中的文字不会被提取）。',
    wordCount: countWords(text),
  }
}

export async function parseFile(file: File): Promise<ParseResult> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.pdf')) return parsePdf(file)
  if (lower.endsWith('.docx')) return parseDocx(file)
  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = (await file.text()).trim()
    return { text, fileName: file.name, fileType: 'txt', wordCount: countWords(text) }
  }
  throw new Error('仅支持 PDF、DOCX 或 TXT 文件。旧版 .doc 请先另存为 .docx。')
}

/** A quick, honest sanity check used by the UI before generating. */
export function textHealth(analysis: ChapterAnalysis): {
  level: 'good' | 'thin' | 'empty'
  message: string
} {
  if (analysis.wordCount < 40) {
    return {
      level: 'empty',
      message: '文本太短，无法从课文中提取主题与证据。请补充正文（建议 150 词以上）。',
    }
  }
  if (analysis.wordCount < 120 || analysis.sentences.length < 3) {
    return { level: 'thin', message: '文本偏短，活动会更多依赖通用支架。补充一段正文效果更好。' }
  }
  return { level: 'good', message: '文本量足够支撑内容相关的活动设计。' }
}
