import type { Activity, ActivityType, Lang, Settings, SkillId, Step } from '../types'
import { allocateMinutes } from './generator'

export const LLM_STORAGE_KEY = 'cft-designer.llm.v1'

export interface LLMConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export const DEFAULT_LLM_BASE = 'https://api.openai.com/v1'

export function loadLLMConfig(): LLMConfig {
  try {
    const raw = localStorage.getItem(LLM_STORAGE_KEY)
    if (!raw) return { baseUrl: DEFAULT_LLM_BASE, model: '', apiKey: '' }
    const parsed = JSON.parse(raw) as Partial<LLMConfig>
    return {
      baseUrl: parsed.baseUrl || DEFAULT_LLM_BASE,
      model: parsed.model || '',
      apiKey: parsed.apiKey || '',
    }
  } catch {
    return { baseUrl: DEFAULT_LLM_BASE, model: '', apiKey: '' }
  }
}

export function saveLLMConfig(config: LLMConfig): void {
  localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(config))
}

export function clearLLMConfig(): void {
  localStorage.removeItem(LLM_STORAGE_KEY)
}

const SKILL_IDS: SkillId[] = [
  'evidence',
  'perspective',
  'alternatives',
  'criteria',
  'flexibility',
  'transfer',
  'inference',
  'framing',
]
const KINDS: ActivityType[] = ['debate', 'text', 'roleplay', 'project', 'game', 'writing', 'discussion']

function langInstruction(lang: Lang): string {
  if (lang === 'en') return 'Write every field in English.'
  if (lang === 'zh') return 'Write every field in Simplified Chinese (keep quotations from the chapter in their original English).'
  return 'Write every field bilingually: Simplified Chinese first, then an English version, separated by a newline.'
}

function buildPrompt(text: string, settings: Settings): string {
  const constraints = settings.constraints.length
    ? settings.constraints.join(', ')
    : 'none specified'
  return `You are an experienced ESL/EAL curriculum designer who specialises in critical thinking and cognitive flexibility.

Design ${settings.count} classroom activities (between 3 and 5) for ONE specific textbook chapter.

CHAPTER TEXT (verbatim, may be truncated):
"""
${text.slice(0, 8000)}
"""

CLASS CONTEXT
- Student level: ${settings.level} (CEFR)
- Total class time: ${settings.duration} minutes
- Preferred activity types: ${settings.types.length ? settings.types.join(', ') : 'any'}
- Thinking skills to emphasise: ${settings.skills.length ? settings.skills.join(', ') : 'evidence judgement, perspective taking, alternatives, criteria, flexibility'}
- Constraints: ${constraints}
- Language: ${langInstruction(settings.lang)}

HARD REQUIREMENTS
1. Every activity must quote or paraphrase SPECIFIC content from the chapter: names, numbers, phrases, events, claims. Never write generic activities that could fit any text.
2. Each activity must explicitly train BOTH judgement (evidence evaluation, criteria, claim testing) AND cognitive flexibility (perspective shift, alternative generation, reframing).
3. Total minutes across activities must equal ${settings.duration}. Respect the level: A2 needs frames and L1 support; C1 needs hedging and meta-reflection.
4. Steps must be practical for a real classroom, with concrete teacher moves.

Return ONLY valid JSON, no markdown fences, using this shape:
{
  "activities": [
    {
      "name": "string",
      "oneLiner": "string",
      "kind": "debate|text|roleplay|project|game|writing|discussion",
      "duration": 20,
      "chapterLink": "string, quotes the chapter",
      "objectives": ["string"],
      "skills": ["evidence|perspective|alternatives|criteria|flexibility|transfer|inference|framing"],
      "judgmentDesign": "string",
      "flexibilityDesign": "string",
      "materials": ["string"],
      "steps": [{ "title": "string", "detail": "string", "weight": 1 }],
      "teacherPrompts": ["string"],
      "grouping": "string",
      "differentiation": "string",
      "rubric": [{ "criterion": "string", "levels": ["emerging", "proficient", "excellent"] }],
      "compress": ["string"],
      "extend": ["string"],
      "anchorQuote": "string"
    }
  ]
}`
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function strArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return fallback
  const items = value.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean)
  return items.length ? items : fallback
}

function normalize(raw: unknown, settings: Settings): Activity[] {
  const source = raw as { activities?: unknown }
  const list = Array.isArray(source?.activities) ? source.activities : []
  if (!list.length) throw new Error('模型没有返回 activities 数组')

  const drafts = list.slice(0, 5).map((item, index) => {
    const a = item as Record<string, unknown>
    const skills = strArray(a.skills).filter((s): s is SkillId => SKILL_IDS.includes(s as SkillId))
    const kind = KINDS.includes(a.kind as ActivityType) ? (a.kind as ActivityType) : 'text'
    const steps: Step[] = Array.isArray(a.steps)
      ? (a.steps as Record<string, unknown>[]).map((s) => ({
          title: str(s.title, 'Step'),
          detail: str(s.detail, ''),
          weight: typeof s.weight === 'number' && s.weight > 0 ? s.weight : 1,
        }))
      : []
    const rubric = Array.isArray(a.rubric)
      ? (a.rubric as Record<string, unknown>[]).map((r) => {
          const levels = Array.isArray(r.levels) ? r.levels : []
          return {
            criterion: str(r.criterion, settings.lang === 'en' ? 'Criterion' : '评价维度'),
            levels: [
              str(levels[0], '—'),
              str(levels[1], '—'),
              str(levels[2], '—'),
            ] as [string, string, string],
          }
        })
      : []

    return {
      templateId: 'llm',
      kind,
      name: str(a.name, `Activity ${index + 1}`),
      oneLiner: str(a.oneLiner),
      duration: typeof a.duration === 'number' ? a.duration : 20,
      chapterLink: str(a.chapterLink),
      objectives: strArray(a.objectives),
      skills: skills.length ? skills : (['evidence', 'flexibility'] as SkillId[]),
      judgmentDesign: str(a.judgmentDesign),
      flexibilityDesign: str(a.flexibilityDesign),
      materials: strArray(a.materials, [settings.lang === 'en' ? 'Board, paper' : '黑板、纸笔']),
      steps: steps.length
        ? steps
        : [{ title: settings.lang === 'en' ? 'Warm-up' : '导入', detail: str(a.oneLiner), weight: 1 }],
      teacherPrompts: strArray(a.teacherPrompts),
      grouping: str(a.grouping),
      differentiation: str(a.differentiation),
      rubric,
      compress: strArray(a.compress, ['—']),
      extend: strArray(a.extend, ['—']),
      anchorQuote: str(a.anchorQuote),
      source: 'llm' as const,
      id: `llm-${index + 1}`,
    }
  })

  // Trust the structure but not the model's arithmetic: re-balance minutes.
  const minutes = allocateMinutes(
    drafts.map((d) => d.duration),
    Math.max(20, settings.duration),
  )
  return drafts.map((d, i) => ({ ...d, duration: minutes[i] }))
}

export async function generateWithLLM(
  text: string,
  settings: Settings,
  config: LLMConfig,
  signal?: AbortSignal,
): Promise<Activity[]> {
  if (!config.apiKey) throw new Error('缺少 API Key')
  if (!config.model) throw new Error('缺少模型名称')

  const base = config.baseUrl.replace(/\/+$/, '')
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.85,
      messages: [
        {
          role: 'system',
          content:
            'You design classroom activities for English teachers. You always anchor tasks in the specific text supplied, and you never invent facts about it.',
        },
        { role: 'user', content: buildPrompt(text, settings) },
      ],
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    if (response.status === 401) throw new Error('API Key 无效或已过期（401）')
    if (response.status === 429) throw new Error('请求被限流（429），请稍后重试')
    throw new Error(`LLM 接口错误 ${response.status}：${detail.slice(0, 200)}`)
  }

  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
  const content = data.choices?.[0]?.message?.content ?? ''
  const start = content.indexOf('{')
  const end = content.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('模型返回内容不是 JSON')
  return normalize(JSON.parse(content.slice(start, end + 1)), settings)
}
