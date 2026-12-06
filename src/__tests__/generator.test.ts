import { describe, expect, it } from 'vitest'
import { SAMPLE_TEXT } from '../lib/sample'
import { allocateMinutes, generatePlan, stepMinutes } from '../lib/generator'
import { activityToMarkdown, planToMarkdown } from '../lib/markdown'
import type { Settings } from '../types'

const BASE: Settings = {
  level: 'B1',
  duration: 45,
  count: 4,
  types: [],
  skills: ['evidence', 'perspective', 'flexibility'],
  lang: 'zh',
  constraints: [],
}

function plan(overrides: Partial<Settings> = {}) {
  return generatePlan({ text: SAMPLE_TEXT, settings: { ...BASE, ...overrides }, seed: 7 })
}

describe('time allocation', () => {
  it('always sums to the requested class time', () => {
    expect(allocateMinutes([1, 1, 1], 45).reduce((a, b) => a + b, 0)).toBe(45)
    expect(allocateMinutes([1.15, 1, 0.95, 0.9], 60).reduce((a, b) => a + b, 0)).toBe(60)
  })

  it('distributes step minutes without losing any', () => {
    const minutes = stepMinutes([{ weight: 1 }, { weight: 1.4 }, { weight: 1.6 }], 25)
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(25)
    expect(Math.max(...minutes)).toBeGreaterThan(Math.min(...minutes))
  })
})

describe('generation', () => {
  it('produces 3–5 activities that together fill the class', () => {
    const result = plan()
    expect(result.activities.length).toBe(4)
    expect(result.activities.reduce((sum, a) => sum + a.duration, 0)).toBe(45)
    result.activities.forEach((activity) => {
      expect(activity.steps.length).toBeGreaterThanOrEqual(4)
      expect(activity.objectives.length).toBeGreaterThanOrEqual(2)
      expect(activity.rubric).toHaveLength(3)
      expect(activity.teacherPrompts.length).toBeGreaterThanOrEqual(3)
      expect(activity.compress.length).toBeGreaterThan(1)
      expect(activity.extend.length).toBeGreaterThan(1)
    })
  })

  it('ties every activity to the chapter instead of generic filler', () => {
    const result = plan()
    const corpus = result.activities.map((a) => `${a.name} ${a.chapterLink} ${a.anchorQuote ?? ''}`).join(' ')
    expect(corpus.toLowerCase()).toMatch(/market|ashwell|priya|patel|bramford|stall/)
    result.activities.forEach((activity) => {
      const mentionsText =
        /market|ashwell|priya|patel|bramford|stall|plaza|oakfield|roof/i.test(activity.chapterLink) ||
        (activity.anchorQuote?.length ?? 0) > 40
      expect(mentionsText).toBe(true)
      expect(activity.judgmentDesign.length).toBeGreaterThan(40)
      expect(activity.flexibilityDesign.length).toBeGreaterThan(40)
    })
  })

  it('changes the schedule when class time changes', () => {
    const short = plan({ duration: 45 })
    const long = plan({ duration: 90 })
    const shortTotal = short.activities.reduce((s, a) => s + a.duration, 0)
    const longTotal = long.activities.reduce((s, a) => s + a.duration, 0)
    expect(longTotal).toBe(90)
    expect(longTotal).toBeGreaterThan(shortTotal)
    const shortFirst = short.activities[0].steps.map((s) => s.weight)
    expect(shortFirst.length).toBe(long.activities[0].steps.length)
    // Step timings must reflect the larger slot.
    expect(stepMinutes(long.activities[0].steps, long.activities[0].duration)[0]).toBeGreaterThan(
      stepMinutes(short.activities[0].steps, short.activities[0].duration)[0],
    )
  })

  it('re-balances minutes when the student level changes', () => {
    const a2 = plan({ level: 'A2', types: ['text', 'debate'], count: 3, duration: 60 })
    const c1 = plan({ level: 'C1', types: ['text', 'debate'], count: 3, duration: 60 })
    const firstTextA2 = a2.activities.find((a) => a.kind === 'text')!.duration
    const firstTextC1 = c1.activities.find((a) => a.kind === 'text')!.duration
    expect(firstTextA2).toBeGreaterThan(firstTextC1)
    expect(a2.activities.reduce((sum, a) => sum + a.duration, 0)).toBe(60)
    expect(c1.activities.reduce((sum, a) => sum + a.duration, 0)).toBe(60)
  })

  it('changes scaffolding when the student level changes', () => {
    const a2 = plan({ level: 'A2' }).activities[0].differentiation
    const c1 = plan({ level: 'C1' }).activities[0].differentiation
    expect(a2).toContain('句型卡')
    expect(c1).toContain('模糊限制语')
    expect(a2).not.toBe(c1)
  })

  it('honours activity type preferences and skill requests', () => {
    const debate = plan({ types: ['debate'], count: 3, skills: ['perspective'] })
    expect(debate.activities[0].kind).toBe('debate')
    const writing = plan({ types: ['writing'], count: 3 })
    expect(writing.activities[0].kind).toBe('writing')
    const skills = plan({ skills: ['transfer'], count: 3 }).activities.flatMap((a) => a.skills)
    expect(skills).toContain('transfer')
  })

  it('offers distinct chapter anchors across activities', () => {
    const quotes = plan().activities.map((a) => a.anchorQuote).filter(Boolean)
    expect(new Set(quotes).size).toBe(quotes.length)
  })

  it('adapts grouping and materials to classroom constraints', () => {
    const constrained = plan({ constraints: ['largeClass', 'noDevice', 'individualOutput'] })
    expect(constrained.activities[0].grouping).toContain('4–5 人')
    expect(constrained.activities[0].materials.join(' ')).toContain('打印')
  })

  it('produces bilingual and English variants', () => {
    const bi = plan({ lang: 'bi' }).activities[0]
    expect(bi.judgmentDesign).toContain('\n')
    const en = plan({ lang: 'en' }).activities[0]
    expect(en.judgmentDesign).not.toMatch(/[\u4e00-\u9fff]/)
  })

  it('warns instead of inventing content for very short text', () => {
    const tiny = generatePlan({ text: 'A short note.', settings: BASE })
    expect(tiny.warnings.length).toBeGreaterThan(0)
  })
})

describe('markdown export', () => {
  it('contains every required section', () => {
    const result = plan()
    const md = planToMarkdown(result, BASE)
    ;['判断力', '思维灵活性', '教师引导问题', '评价量规', '时间压缩', '时间扩展'].forEach((key) => {
      expect(md).toContain(key)
    })
    expect(md.split('## ').length).toBeGreaterThan(result.activities.length)
    const single = activityToMarkdown(result.activities[0], 'zh', 1)
    expect(single).toContain('### ')
    expect(single).toContain('| ')
  })
})
