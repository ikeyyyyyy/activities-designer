import { useState } from 'react'
import type { Activity, Lang } from '../types'
import { TYPES, skillLabel } from '../lib/i18n'
import { stepMinutes } from '../lib/generator'

interface Props {
  activity: Activity
  index: number
  lang: Lang
  onCopy: (activity: Activity) => void
  onRewrite: (activity: Activity) => void
  canRewrite: boolean
}

export default function ActivityCard({ activity, index, lang, onCopy, onRewrite, canRewrite }: Props) {
  const [open, setOpen] = useState(index === 1)
  const minutes = stepMinutes(activity.steps, activity.duration)

  return (
    <article className="act" id={activity.id}>
      <header className="act__head">
        <div className="act__index">{String(index).padStart(2, '0')}</div>
        <div className="act__title">
          <h3>{activity.name}</h3>
          <p>{activity.oneLiner}</p>
        </div>
        <div className="act__meta">
          <span className="pill pill--time">{activity.duration}′</span>
          {activity.source === 'llm' && <span className="pill pill--llm">LLM</span>}
        </div>
      </header>

      <div className="act__skills">
        {activity.skills.map((skill) => (
          <span className="tag tag--skill" key={skill}>
            {skillLabel(skill, lang)}
          </span>
        ))}
        <span className="tag tag--kind">
          {TYPES.find((t) => t.id === activity.kind)?.[lang === 'en' ? 'en' : 'zh'] ?? activity.kind}
        </span>
      </div>

      <div className="act__link">
        <span className="act__link-label">对应章节</span>
        <p>{activity.chapterLink}</p>
      </div>

      <div className="act__design">
        <div className="design-box">
          <h4>判断力 · 设计点</h4>
          <p>{activity.judgmentDesign}</p>
        </div>
        <div className="design-box design-box--alt">
          <h4>灵活性 · 设计点</h4>
          <p>{activity.flexibilityDesign}</p>
        </div>
      </div>

      <div className="act__objectives">
        <h4>教学目标</h4>
        <ul>
          {activity.objectives.map((objective) => (
            <li key={objective}>{objective}</li>
          ))}
        </ul>
      </div>

      <div className="act__actions">
        <button className={`text-btn text-btn--strong ${open ? 'is-open' : ''}`} onClick={() => setOpen(!open)}>
          {open ? '收起完整流程' : '展开完整流程（材料 / 步骤 / 量规 / 时间调整）'}
        </button>
        <div className="act__actions-right">
          {canRewrite && (
            <button className="text-btn" onClick={() => onRewrite(activity)}>
              换一个版本
            </button>
          )}
          <button className="text-btn" onClick={() => onCopy(activity)}>
            复制活动
          </button>
        </div>
      </div>

      {open && (
        <div className="act__detail">
          <div className="detail-block">
            <h4>所需材料</h4>
            <ul className="bullets">
              {activity.materials.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="detail-block">
            <h4>分步流程</h4>
            <ol className="steps">
              {activity.steps.map((step, i) => (
                <li key={step.title + i}>
                  <div className="steps__head">
                    <span className="steps__title">{step.title}</span>
                    <span className="steps__time">{minutes[i]} min</span>
                  </div>
                  <p>{step.detail}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="detail-block">
            <h4>教师引导问题</h4>
            <ul className="bullets bullets--quote">
              {activity.teacherPrompts.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>

          <div className="detail-grid">
            <div className="detail-block">
              <h4>小组 / 个人安排</h4>
              <p className="pre">{activity.grouping}</p>
            </div>
            <div className="detail-block">
              <h4>差异化建议</h4>
              <p className="pre">{activity.differentiation}</p>
            </div>
          </div>

          <div className="detail-block">
            <h4>评价量规</h4>
            <div className="rubric-wrap">
              <table className="rubric">
                <thead>
                  <tr>
                    <th>维度</th>
                    <th>仍在形成</th>
                    <th>熟练</th>
                    <th>出色</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.rubric.map((row) => (
                    <tr key={row.criterion}>
                      <th scope="row">{row.criterion}</th>
                      {row.levels.map((level, i) => (
                        <td key={i}>{level}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="detail-grid">
            <div className="detail-block detail-block--slim">
              <h4>时间压缩</h4>
              <ul className="bullets">
                {activity.compress.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
            <div className="detail-block detail-block--slim">
              <h4>时间扩展</h4>
              <ul className="bullets">
                {activity.extend.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          </div>

          {activity.anchorQuote && (
            <p className="act__quote">“{activity.anchorQuote}”</p>
          )}
        </div>
      )}
    </article>
  )
}
