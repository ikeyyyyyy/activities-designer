import { useRef, useState } from 'react'
import { parseFile, type ParseResult } from '../lib/parse'

interface Props {
  onParsed: (result: ParseResult) => void
  onError: (message: string) => void
}

const SAMPLES = [
  { label: '示例 PDF', file: 'sample-chapter.pdf', hint: '2 页，含标题与正文' },
  { label: '示例 DOCX', file: 'sample-chapter.docx', hint: 'Word 版，带小标题' },
]

export default function UploadPanel({ onParsed, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState('')
  const [parsedName, setParsedName] = useState('')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setParsing(file.name)
    setParsedName('')
    try {
      const result = await parseFile(file)
      setParsedName(result.fileName)
      onParsed(result)
    } catch (error) {
      onError(error instanceof Error ? error.message : '解析失败，请换一个文件重试。')
    } finally {
      setParsing('')
    }
  }

  return (
    <section className="panel" id="workbench">
      <div className="panel__head">
        <span className="panel__num">01</span>
        <div>
          <h2>上传课本章节</h2>
          <p>PDF 用 pdf.js 提取、Word 用 mammoth.js 提取，全部在浏览器本地完成，文件不会离开你的电脑。</p>
        </div>
      </div>

      <div
        className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void handleFile(e.dataTransfer.files[0])
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          hidden
          onChange={(e) => {
            void handleFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {parsing ? (
          <>
            <span className="spinner" aria-hidden="true" />
            <strong>正在解析 {parsing}…</strong>
            <span className="dropzone__hint">大文件需要几秒钟，请不要关闭页面。</span>
          </>
        ) : (
          <>
            <span className="dropzone__icon" aria-hidden="true">
              ↑
            </span>
            <strong>把 PDF / DOCX 拖到这里，或点击选择文件</strong>
            <span className="dropzone__hint">支持 .pdf .docx .txt · 扫描版 PDF 会给出提示，不会伪造内容</span>
          </>
        )}
      </div>

      <div className="sample-row">
        <div className="sample-row__label">
          <strong>没有现成文件？</strong>
          <span>示例章节为自编材料，可自由用于测试。</span>
        </div>
        <div className="sample-row__actions">
          {SAMPLES.map((item) => (
            <a
              key={item.file}
              className="chip-link"
              href={`${import.meta.env.BASE_URL}samples/${item.file}`}
              download
              title={item.hint}
            >
              {item.label} ↓
            </a>
          ))}
        </div>
      </div>

      {parsedName && (
        <p className="inline-note inline-note--ok">
          已载入 <strong>{parsedName}</strong>。解析结果在下方预览，可直接修改。
        </p>
      )}
    </section>
  )
}
