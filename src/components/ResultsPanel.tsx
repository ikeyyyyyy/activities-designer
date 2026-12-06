import type { Activity, Settings } from '../types'
import type { GeneratedPlan } from '../lib/generator'
import { skillLabel } from '../lib/i18n'
import ActivityCard from './ActivityCard'

interface Props {
  plan: GeneratedPlan | null
  settings: Settings
  mode: 'local' | 'llm'
  busy: boolean
  onExport: () => void
  onShuffle: () => void
  onCopyActivity: (activity: Activity) => void
  onRewrite: (activity: Activity) => void
  onGenerate: () => void
  hasText: boolean
}

export default function ResultsPanel({
  plan,
  settings,
  mode,
  busy,
  onExport,
  onShuffle,
  onCopyActivity,
  onRewrite,
  onGenerate,
  hasText,
}: Props) {
  const skills = plan ? [...new Set(plan.activities.flatMap((a) => a.skills))] : []
  const total = plan ? plan.activities.reduce((sum, a) => sum + a.duration, 0) : 0

  return (
    <section className="panel results" id="results">
      <div className="panel__head">
        <span className="panel__num">04</span>
        <div>
          <h2>生成结果</h2>
          <p>每个活动都写明“判断力”和“灵活性”的设计机制，以及可按时间伸缩的方案。</p>
        </div>
        {plan && (
          <div className="results__tools">
            <button className="btn btn--ghost btn--sm" onClick={onShuffle} disabled={busy} type="button">
              换一组
            </button>
            <button className="btn btn--primary btn--sm" onClick={onExport} type="button">
              导出 Markdown
            </button>
          </div>
        )}
      </div>

      {!plan && (
        <div className="empty">
          <div className="empty__art" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <h3>还没有生成活动</h3>
          <p>
            完成上面三步后点“生成”。默认使用本地规则引擎：它会读出本章的高频词、主张句、证据句、转折句与人物，再把它们分配进不同的活动结构。
          </p>
          <button className="btn btn--primary" onClick={onGenerate} disabled={!hasText || busy} type="button">
            {busy ? '生成中…' : '生成活动方案'}
          </button>
          {!hasText && <span className="empty__hint">先上传章节或载入示例文本</span>}
        </div>
      )}

      {plan && (
        <>
          <div className="summary">
            <div className="summary__main">
              <span className={`pill ${mode === 'llm' ? 'pill--llm' : 'pill--local'}`}>
                {mode === 'llm' ? 'LLM 增强模式' : '本地模板模式'}
              </span>
              <span className="summary__text">
                {plan.activities.length} 个活动 · 合计 {total} 分钟 · 设定 {settings.duration} 分钟 ·{' '}
                {settings.level}
              </span>
            </div>
            <div className="summary__skills">
              {skills.map((s) => (
                <span className="tag tag--skill" key={s}>
                  {skillLabel(s, settings.lang)}
                </span>
              ))}
            </div>
          </div>

          <div className="gist">
            <span className="gist__label">章节核心</span>
            <p>“{plan.analysis.gist}”</p>
            {plan.analysis.tension && (
              <span className="gist__tension">
                张力：{plan.analysis.tension.zh[0]} ↔ {plan.analysis.tension.zh[1]}
              </span>
            )}
          </div>

          {plan.warnings.map((warning) => (
            <p className="inline-note inline-note--warn" key={warning}>
              {warning}
            </p>
          ))}

          <div className="act-list">
            {plan.activities.map((activity, i) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                index={i + 1}
                lang={settings.lang}
                onCopy={onCopyActivity}
                onRewrite={onRewrite}
                canRewrite={activity.source === 'local'}
              />
            ))}
          </div>

          <p className="results__foot">
            活动是“可用的初稿”，不是最终教案。上课前请按班级实际调整人名、时间与语言难度；导出后可在 Word /
            Notion 中继续编辑。
          </p>
        </>
      )}
    </section>
  )
}
