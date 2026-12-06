/**
 * Generates the two sample files shipped in public/samples:
 *   - sample-chapter.pdf
 *   - sample-chapter.docx
 *
 * The text is read straight from src/lib/sample.ts so the downloadable files
 * and the in-app "示例章节" button can never drift apart.
 *
 * Run with: npm run samples
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const source = readFileSync(resolve(root, 'src/lib/sample.ts'), 'utf8')

const title = /SAMPLE_TITLE = '([^']+)'/.exec(source)?.[1] ?? 'Sample Chapter'
const body = /SAMPLE_TEXT = `([\s\S]*?)`/.exec(source)?.[1]
if (!body) throw new Error('Could not read SAMPLE_TEXT from src/lib/sample.ts')

const paragraphs = body
  .trim()
  .split(/\n{2,}/)
  .map((p) => p.replace(/\s+/g, ' ').trim())
  .filter(Boolean)

const outDir = resolve(root, 'public/samples')
mkdirSync(outDir, { recursive: true })

/* ------------------------------------------------------------------ docx --- */

const doc = new Document({
  creator: 'Critical & Flexible Thinking Activity Designer',
  title,
  description: 'Self-authored sample chapter for testing the activity designer.',
  sections: [
    {
      properties: {},
      children: [
        new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
        new Paragraph({
          children: [
            new TextRun({
              text: 'Sample chapter · self-authored for demo purposes · free to reuse',
              italics: true,
              color: '6B7682',
              size: 20,
            }),
          ],
          spacing: { after: 240 },
        }),
        ...paragraphs.map(
          (text) =>
            new Paragraph({
              children: [new TextRun({ text, size: 24 })],
              spacing: { after: 200, line: 360 },
            }),
        ),
        new Paragraph({
          children: [
            new TextRun({
              text: 'End of sample chapter.',
              italics: true,
              color: '6B7682',
              size: 20,
            }),
          ],
          spacing: { before: 240 },
        }),
      ],
    },
  ],
})

const docxBuffer = await Packer.toBuffer(doc)
writeFileSync(resolve(outDir, 'sample-chapter.docx'), docxBuffer)

/* ------------------------------------------------------------------- pdf --- */

const pdf = await PDFDocument.create()
pdf.setTitle(title)
pdf.setAuthor('Critical & Flexible Thinking Activity Designer')

const font = await pdf.embedFont(StandardFonts.TimesRoman)
const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
const pageWidth = 595.28
const pageHeight = 841.89
const margin = 64
const maxWidth = pageWidth - margin * 2

function wrap(text, size, usedFont) {
  const words = text.split(' ')
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (usedFont.widthOfTextAtSize(next, size) > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

let page = pdf.addPage([pageWidth, pageHeight])
let y = pageHeight - margin

page.drawText(title, { x: margin, y: y - 6, size: 20, font: bold, color: rgb(0.1, 0.14, 0.17) })
y -= 26
page.drawText('Self-authored sample chapter for the Critical & Flexible Thinking Activity Designer.', {
  x: margin,
  y,
  size: 9,
  font,
  color: rgb(0.42, 0.46, 0.51),
})
y -= 26

for (const paragraph of paragraphs) {
  const lines = wrap(paragraph, 11, font)
  for (const line of lines) {
    if (y < margin + 24) {
      page = pdf.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
    }
    page.drawText(line, { x: margin, y, size: 11, font, color: rgb(0.11, 0.14, 0.17) })
    y -= 16.5
  }
  y -= 10
}

const pdfBytes = await pdf.save()
writeFileSync(resolve(outDir, 'sample-chapter.pdf'), pdfBytes)

console.log(`✓ ${title}`)
console.log(`✓ public/samples/sample-chapter.docx (${docxBuffer.length} bytes)`)
console.log(`✓ public/samples/sample-chapter.pdf (${pdfBytes.length} bytes)`)
