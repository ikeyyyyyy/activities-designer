import type { ChapterAnalysis } from '../types'
import { textHealth } from '../lib/parse'

interface Props {
  text: string
  onChange: (value: string) => void
  analysis: ChapterAnalysis | null
  onSample: () => void
}

export default function TextEditor({ text, onChange, analysis, onSample }: Props) {
  const health = analysis ? textHealth(analysis) : null

  return (
    <section className="panel">
      <div className="panel__head">
        <span className="panel__num">02</span>
        <div>
          <h2>核对文本</h2>
          <p>解析结果可能有分栏错位或多余换行。先改到“读得通”，生成的活动才会对准课文。</p>
        </div>
      </div>

      {analysis && analysis.wordCount > 0 && (
        <div className="stats">
          <div className="stat">
            <span>{analysis.wordCount}</span>
            <em>词 / 字</em>
          </div>
          <div className="stat">
            <span>{analysis.sentences.length}</span>
            <em>句</em>
          </div>
          <div className="stat">
            <span>{analysis.readingMinutes}′</span>
            <em>参考阅读</em>
          </div>
          <div className="stat stat--wide">
            <span>
              {analysis.themes.length
                ? analysis.themes.map((t) => t.labelZh).join(' · ')
                : '未识别主题'}
            </span>
            <em>主题识别</em>
          </div>
        </div>
      )}

      {analysis && analysis.keyTerms.length > 0 && (
        <div className="terms">
          <span className="terms__label">关键词</span>
          {analysis.keyTerms.slice(0, 7).map((term) => (
            <span className="tag tag--term" key={term}>
              {term}
            </span>
          ))}
        </div>
      )}

      <div className="editor">
        <textarea
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder="在这里粘贴课文正文（150 词以上效果最好）……&#10;&#10;也可以先点右上角「加载示例章节」看看完整流程。"
          spellCheck={false}
          rows={13}
        />
        <div className="editor__foot">
          <span>{text.length.toLocaleString()} 字符</span>
          <div className="editor__foot-actions">
            {!text && (
              <button className="text-btn" onClick={onSample}>
                加载示例章节
              </button>
            )}
            {text && (
              <button className="text-btn" onClick={() => onChange('')}>
                清空
              </button>
            )}
          </div>
        </div>
      </div>

      {health && (
        <p className={`inline-note inline-note--${health.level}`}>
          {health.level === 'good' ? '✓ ' : '! '}
          {health.message}
        </p>
      )}
    </section>
  )
}
