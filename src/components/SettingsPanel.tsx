import type { Settings } from '../types'
import { CONSTRAINTS, LEVELS, SKILLS, TYPES } from '../lib/i18n'
import type { LLMConfig } from '../lib/llm'

interface Props {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onGenerate: () => void
  busy: boolean
  stale: boolean
  hasText: boolean
  llmEnabled: boolean
  onToggleLlm: (value: boolean) => void
  llmConfig: LLMConfig
  onLLMChange: (config: LLMConfig) => void
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export default function SettingsPanel({
  settings,
  onChange,
  onGenerate,
  busy,
  stale,
  hasText,
  llmEnabled,
  onToggleLlm,
  llmConfig,
  onLLMChange,
}: Props) {
  return (
    <section className="panel panel--settings">
      <div className="panel__head">
        <span className="panel__num">03</span>
        <div>
          <h2>设定课堂</h2>
          <p>这些参数会直接改变活动的时长分配、语言支架与差异化建议。</p>
        </div>
      </div>

      <div className="field">
        <label className="field__label">学生水平 / 年级</label>
        <div className="segmented segmented--grid">
          {LEVELS.map((level) => (
            <button
              key={level.id}
              className={`seg ${settings.level === level.id ? 'seg--on' : ''}`}
              onClick={() => onChange({ level: level.id })}
              type="button"
            >
              {level.zh.replace(/（.*?）/g, '')}
              <em>{level.id}</em>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label">
          课堂总时长 <span className="field__hint">分钟</span>
        </label>
        <div className="duration-row">
          {[45, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              className={`seg seg--pill ${settings.duration === d ? 'seg--on' : ''}`}
              onClick={() => onChange({ duration: d })}
            >
              {d}′
            </button>
          ))}
          <input
            type="number"
            min={20}
            max={180}
            value={settings.duration}
            onChange={(e) => onChange({ duration: Math.min(180, Math.max(20, Number(e.target.value) || 45)) })}
            aria-label="自定义课堂时长"
          />
        </div>
      </div>

      <div className="field">
        <label className="field__label">活动数量</label>
        <div className="segmented">
          {[3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={`seg ${settings.count === n ? 'seg--on' : ''}`}
              onClick={() => onChange({ count: n })}
            >
              {n} 个
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label">活动输出语言</label>
        <div className="segmented">
          {[
            { id: 'zh' as const, label: '中文' },
            { id: 'en' as const, label: 'English' },
            { id: 'bi' as const, label: '双语' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`seg ${settings.lang === opt.id ? 'seg--on' : ''}`}
              onClick={() => onChange({ lang: opt.id })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label">
          活动类型偏好 <span className="field__hint">可多选，留空则由系统配比</span>
        </label>
        <div className="chips">
          {TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              className={`tag tag--toggle ${settings.types.includes(type.id) ? 'tag--on' : ''}`}
              onClick={() => onChange({ types: toggle(settings.types, type.id) })}
            >
              {type.zh}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label">重点思维技能</label>
        <div className="chips">
          {SKILLS.map((skill) => (
            <button
              key={skill.id}
              type="button"
              className={`tag tag--toggle ${settings.skills.includes(skill.id) ? 'tag--on' : ''}`}
              onClick={() => onChange({ skills: toggle(settings.skills, skill.id) })}
            >
              {skill.zh}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label">课堂限制</label>
        <div className="chips">
          {CONSTRAINTS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tag tag--toggle ${settings.constraints.includes(item.id) ? 'tag--on' : ''}`}
              onClick={() => onChange({ constraints: toggle(settings.constraints, item.id) })}
            >
              {item.zh}
            </button>
          ))}
        </div>
      </div>

      <div className="llm">
        <label className="switch-row">
          <span>
            <strong>使用自己的 LLM API Key</strong>
            <em>可选增强：更自由的表达，失败自动回退本地模板</em>
          </span>
          <input
            type="checkbox"
            checked={llmEnabled}
            onChange={(e) => onToggleLlm(e.target.checked)}
          />
          <span className="switch" aria-hidden="true" />
        </label>

        {llmEnabled && (
          <div className="llm__body">
            <p className="warn-box">
              ⚠️ Key 只保存在<strong>本机浏览器 localStorage</strong>，并直接发送到你填写的接口地址；本项目没有后端，不会收集
              Key。公用电脑请勿保存，用完后点“清除”。
            </p>
            <label className="mini-field">
              <span>接口地址（OpenAI 兼容）</span>
              <input
                type="url"
                value={llmConfig.baseUrl}
                placeholder="https://api.openai.com/v1"
                onChange={(e) => onLLMChange({ ...llmConfig, baseUrl: e.target.value })}
              />
            </label>
            <label className="mini-field">
              <span>模型名称</span>
              <input
                type="text"
                value={llmConfig.model}
                placeholder="gpt-4o-mini / deepseek-chat / qwen-plus"
                onChange={(e) => onLLMChange({ ...llmConfig, model: e.target.value })}
              />
            </label>
            <label className="mini-field">
              <span>API Key</span>
              <input
                type="password"
                value={llmConfig.apiKey}
                placeholder="sk-..."
                autoComplete="off"
                onChange={(e) => onLLMChange({ ...llmConfig, apiKey: e.target.value })}
              />
            </label>
            <div className="llm__foot">
              <span>浏览器直连可能被 CORS 拦截，这不是 Key 的问题。</span>
              <button
                type="button"
                className="text-btn"
                onClick={() => onLLMChange({ baseUrl: 'https://api.openai.com/v1', model: '', apiKey: '' })}
              >
                清除
              </button>
            </div>
          </div>
        )}
      </div>

      {stale && (
        <p className="inline-note inline-note--warn">设置或文本已修改，重新生成后才会生效。</p>
      )}

      <button className="btn btn--primary btn--block" onClick={onGenerate} disabled={busy} type="button">
        {busy ? (
          <>
            <span className="spinner spinner--light" aria-hidden="true" /> 正在设计活动…
          </>
        ) : (
          <>生成 {settings.count} 个活动 · 共 {settings.duration} 分钟</>
        )}
      </button>
      {!hasText && <p className="cta-hint">先上传文件或载入示例章节，再生成。</p>}
      <p className="cta-hint">生成结果默认遵循“本地模板规则”，不联网、不需要 Key。</p>
    </section>
  )
}
