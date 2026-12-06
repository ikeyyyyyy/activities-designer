import type { Activity, ChapterAnalysis, GenerateInput, Settings } from '../types'
import { analyzeChapter, isTextUsable } from './analyzer'
import { TEMPLATES, makeCtx, type Template } from './templates'

export interface GeneratedPlan {
  activities: Activity[]
  analysis: ChapterAnalysis
  warnings: string[]
}

/**
 * Pick templates by relevance to the requested activity types and thinking
 * skills, then keep the list diverse (no two templates of the same kind when
 * alternatives exist) and pedagogically ordered (analysis → production).
 */
export function selectTemplates(settings: Settings): Template[] {
  const wantedTypes = new Set(settings.types)
  const wantedSkills = settings.skills.length ? settings.skills : []
  const covered = new Set<string>()

  const scored = TEMPLATES.map((template) => {
    // An explicit type preference is a strong signal; non-matching templates
    // stay available only to fill the requested number of activities.
    const typeHit = wantedTypes.size === 0 ? 0 : wantedTypes.has(template.kind) ? 6 : -2.5
    const skillHits = template.skills.filter((s) => wantedSkills.includes(s)).length
    const base = template.weight * 0.4
    return { template, score: typeHit + skillHits * 1.9 + base }
  })

  const picked: Template[] = []
  const count = Math.min(5, Math.max(3, settings.count))

  while (picked.length < count) {
    let best: { template: Template; score: number } | null = null
    for (const entry of scored) {
      if (picked.includes(entry.template)) continue
      let score = entry.score
      if (picked.some((p) => p.kind === entry.template.kind)) score -= 2.5
      // Reward covering a requested skill that nothing has covered yet.
      for (const skill of entry.template.skills) {
        if (wantedSkills.includes(skill) && !covered.has(skill)) score += 0.6
      }
      if (!best || score > best.score) best = { template: entry.template, score }
    }
    if (!best) break
    picked.push(best.template)
    best.template.skills.forEach((s) => covered.add(s))
  }

  // Relevance order: the teacher's stated preference should be visible first.
  return picked
}

/** Split the class minutes across activities, respecting a 8-minute floor. */
export function allocateMinutes(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  let minutes = weights.map((w) => Math.max(8, Math.round((total * w) / sum)))
  let diff = total - minutes.reduce((a, b) => a + b, 0)
  // Rebalance from the largest allocation so the total matches exactly.
  while (diff !== 0) {
    const order = minutes
      .map((m, i) => ({ m, i }))
      .sort((x, y) => (diff > 0 ? x.m - y.m : y.m - x.m))
    const target = order[0].i
    if (minutes[target] + (diff > 0 ? 1 : -1) < 6) break
    minutes[target] += diff > 0 ? 1 : -1
    diff += diff > 0 ? -1 : 1
  }
  return minutes
}

/**
 * CEFR level shifts the time split: lower levels need more time for guided
 * text work, advanced levels need more time for debate and production.
 */
function levelWeight(template: Template, level: Settings['level']): number {
  if (level === 'A2') return template.kind === 'text' || template.kind === 'game' ? 1.18 : 0.94
  if (level === 'C1') return template.kind === 'debate' || template.kind === 'project' ? 1.18 : 0.98
  return 1
}

export function generatePlan(input: GenerateInput): GeneratedPlan {
  const { text, settings } = input
  const seed = input.seed ?? 7
  const analysis = analyzeChapter(text)
  const warnings: string[] = []

  if (!isTextUsable(text)) {
    warnings.push(
      '文本较短（少于 60 词），生成结果会较多依赖通用设计。建议补充章节正文，或直接使用示例章节体验。',
    )
  }
  if (!analysis.claims.length && !analysis.evidence.length) {
    warnings.push('没有识别到明显的主张或证据句，活动会改用复述与推断类支架；请确认文本是完整的课文段落。')
  }

  const templates = selectTemplates(settings)
  const average = Math.round(Math.max(20, settings.duration) / Math.max(1, templates.length))
  if (average < 15) {
    warnings.push(
      `按 ${settings.duration} 分钟安排 ${templates.length} 个活动，平均每个只有约 ${average} 分钟。若想真正展开讨论，建议把时长调到 60 分钟以上，或把活动数量减到 3 个。`,
    )
  }
  const minutes = allocateMinutes(
    templates.map((t) => t.weight * levelWeight(t, settings.level)),
    Math.max(20, settings.duration),
  )

  // One shared anchor pool so two activities never quote the same sentence.
  const usedAnchors = new Set<string>()

  const activities = templates.map((template, index) => {
    const ctx = makeCtx(
      analysis,
      settings.lang,
      settings.level,
      minutes[index],
      Math.max(20, settings.duration),
      seed + index * 17,
      settings.constraints,
      usedAnchors,
    )
    const built = template.build(ctx)
    return {
      ...built,
      id: `act-${index + 1}-${template.id}`,
      duration: minutes[index],
      source: 'local' as const,
    }
  })

  return { activities, analysis, warnings }
}

/** Rewrite a single activity with a new anchor set, keeping its type and slot. */
export function regenerateActivity(
  plan: GeneratedPlan,
  activity: Activity,
  settings: Settings,
  seed: number,
): Activity {
  const template = TEMPLATES.find((t) => t.id === activity.templateId)
  if (!template) return activity
  const ctx = makeCtx(
    plan.analysis,
    settings.lang,
    settings.level,
    activity.duration,
    Math.max(20, settings.duration),
    seed,
    settings.constraints,
    new Set<string>(),
  )
  return { ...template.build(ctx), id: activity.id, duration: activity.duration, source: 'local' }
}

/** Distribute an activity's minutes across its steps (largest remainder). */
export function stepMinutes(steps: { weight: number }[], duration: number): number[] {
  const sum = steps.reduce((a, s) => a + s.weight, 0) || 1
  const raw = steps.map((s) => (duration * s.weight) / sum)
  const base = raw.map((r) => Math.floor(r))
  let remainder = duration - base.reduce((a, b) => a + b, 0)
  const order = raw
    .map((r, i) => ({ frac: r - Math.floor(r), i }))
    .sort((a, b) => b.frac - a.frac)
  for (let k = 0; k < order.length && remainder > 0; k++) {
    base[order[k].i] += 1
    remainder -= 1
  }
  return base
}
