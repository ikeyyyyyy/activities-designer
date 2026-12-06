import { useCallback, useEffect, useMemo, useState } from 'react'
import Header from './components/Header'
import UploadPanel from './components/UploadPanel'
import TextEditor from './components/TextEditor'
import SettingsPanel from './components/SettingsPanel'
import ResultsPanel from './components/ResultsPanel'
import { analyzeChapter, isTextUsable } from './lib/analyzer'
import { generatePlan, regenerateActivity, type GeneratedPlan } from './lib/generator'
import { activityToMarkdown, planToMarkdown } from './lib/markdown'
import { generateWithLLM, loadLLMConfig, saveLLMConfig, type LLMConfig } from './lib/llm'
import { SAMPLE_TEXT } from './lib/sample'
import type { Activity, Settings } from './types'

const DEFAULT_SETTINGS: Settings = {
  level: 'B1',
  duration: 45,
  count: 4,
  types: [],
  skills: ['evidence', 'perspective', 'flexibility'],
  lang: 'zh',
  constraints: [],
}

type Mode = 'local' | 'llm'

export default function App() {
  const [text, setText] = useState('')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [plan, setPlan] = useState<GeneratedPlan | null>(null)
  const [mode, setMode] = useState<Mode>('local')
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)
  const [toast, setToast] = useState<{ kind: 'ok' | 'warn' | 'error'; msg: string } | null>(null)
  const [llmEnabled, setLlmEnabled] = useState(false)
  const [llmConfig, setLlmConfig] = useState<LLMConfig>({ baseUrl: '', model: '', apiKey: '' })
  const [seed, setSeed] = useState(7)

  useEffect(() => {
    const saved = loadLLMConfig()
    setLlmConfig(saved)
    setLlmEnabled(Boolean(saved.apiKey && saved.model))
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4200)
    return () => clearTimeout(timer)
  }, [toast])

  const analysis = useMemo(() => (text.trim() ? analyzeChapter(text) : null), [text])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
    setStale(true)
  }, [])

  const updateText = useCallback((next: string) => {
    setText(next)
    setStale(true)
  }, [])

  const persistLLM = useCallback((next: LLMConfig) => {
    setLlmConfig(next)
    saveLLMConfig(next)
  }, [])

  const scrollToResults = useCallback(() => {
    requestAnimationFrame(() => {
      document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  const runLocal = useCallback(
    (nextSeed: number) => {
      const result = generatePlan({ text, settings, seed: nextSeed })
      setPlan(result)
      setMode('local')
      setStale(false)
      return result
    },
    [text, settings],
  )

  const handleGenerate = useCallback(async () => {
    if (!text.trim()) {
      setToast({ kind: 'warn', msg: '请先上传章节文件，或粘贴一段课文文本。' })
      return
    }
    if (!isTextUsable(text)) {
      setToast({ kind: 'warn', msg: '文本少于 60 词，生成结果会比较通用；建议补充正文。' })
    }
    const nextSeed = seed + 13
    setSeed(nextSeed)
    setBusy(true)

    if (llmEnabled && llmConfig.apiKey && llmConfig.model) {
      try {
        const activities = await generateWithLLM(text, settings, llmConfig)
        const local = generatePlan({ text, settings, seed: nextSeed })
        setPlan({ activities, analysis: local.analysis, warnings: local.warnings })
        setMode('llm')
        setStale(false)
        setToast({ kind: 'ok', msg: '已用你的 LLM 配置生成活动。' })
        scrollToResults()
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误'
        runLocal(nextSeed)
        setToast({ kind: 'warn', msg: `LLM 调用失败，已自动回退到本地模板模式：${message}` })
      } finally {
        setBusy(false)
      }
      return
    }

    // Let the spinner paint before the synchronous generator runs.
    await new Promise((resolve) => setTimeout(resolve, 80))
    runLocal(nextSeed)
    setBusy(false)
    scrollToResults()
  }, [text, settings, seed, llmEnabled, llmConfig, runLocal, scrollToResults])

  const handleShuffle = useCallback(() => {
    if (!plan) return
    const nextSeed = seed + 29
    setSeed(nextSeed)
    if (mode === 'llm') {
      void handleGenerate()
      return
    }
    runLocal(nextSeed)
    setToast({ kind: 'ok', msg: '已换一组角度与课文锚点。' })
  }, [plan, seed, mode, handleGenerate, runLocal])

  const handleRewrite = useCallback(
    (activity: Activity) => {
      if (!plan) return
      const nextSeed = seed + 41
      setSeed(nextSeed)
      const rewritten = regenerateActivity(plan, activity, settings, nextSeed)
      setPlan({ ...plan, activities: plan.activities.map((a) => (a.id === activity.id ? rewritten : a)) })
      setToast({ kind: 'ok', msg: `已重写「${activity.name}」，任务类型与时长保持不变。` })
    },
    [plan, seed, settings],
  )

  const copy = useCallback(async (value: string, okMsg: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setToast({ kind: 'ok', msg: okMsg })
    } catch {
      setToast({ kind: 'error', msg: '浏览器拒绝了剪贴板访问，请手动全选复制。' })
    }
  }, [])

  const handleCopyActivity = useCallback(
    (activity: Activity) => copy(activityToMarkdown(activity, settings.lang), '已复制这个活动的 Markdown。'),
    [copy, settings.lang],
  )

  const handleExport = useCallback(() => {
    if (!plan) return
    const md = planToMarkdown(plan, settings)
    void copy(md, '已复制完整方案（Markdown），可直接粘贴到 Notion / 飞书 / Word。')
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `activity-plan-${settings.level}-${settings.duration}min.md`
    a.click()
    URL.revokeObjectURL(url)
  }, [plan, settings, copy])

  return (
    <div className="app">
      <Header
        onSample={() => {
          updateText(SAMPLE_TEXT)
          setToast({ kind: 'ok', msg: '已载入示例章节《The Market That Would Not Move》。' })
        }}
      />

      <div className="layout">
        <main className="layout__main">
          <UploadPanel
            onParsed={(parsed) => {
              updateText(parsed.text)
              if (parsed.warning) setToast({ kind: 'warn', msg: parsed.warning })
              else setToast({ kind: 'ok', msg: `已解析 ${parsed.fileName}，请核对下方文本。` })
            }}
            onError={(msg) => setToast({ kind: 'error', msg })}
          />

          <TextEditor
            text={text}
            onChange={updateText}
            analysis={analysis}
            onSample={() => updateText(SAMPLE_TEXT)}
          />
        </main>

        <aside className="layout__aside">
          <SettingsPanel
            settings={settings}
            onChange={updateSettings}
            onGenerate={handleGenerate}
            busy={busy}
            stale={stale}
            hasText={Boolean(text.trim())}
            llmEnabled={llmEnabled}
            onToggleLlm={(value) => setLlmEnabled(value)}
            llmConfig={llmConfig}
            onLLMChange={persistLLM}
          />
        </aside>
      </div>

      <ResultsPanel
        plan={plan}
        settings={settings}
        mode={mode}
        busy={busy}
        onExport={handleExport}
        onShuffle={handleShuffle}
        onCopyActivity={handleCopyActivity}
        onRewrite={handleRewrite}
        onGenerate={handleGenerate}
        hasText={Boolean(text.trim())}
      />

      <footer className="footer">
        <div>
          <strong>Critical &amp; Flexible Thinking Activity Designer</strong> · MIT License · 所有文本解析在浏览器内完成
        </div>
        <div className="footer__muted">
          请只上传你拥有使用权的材料。生成结果需教师审校后使用。
        </div>
      </footer>

      {toast && (
        <div className={`toast toast--${toast.kind}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  )
}
