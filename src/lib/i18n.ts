import type { ActivityType, ConstraintId, Lang, Level, SkillId } from '../types'

/** Picks the right string for the current output language. */
export function tx(lang: Lang, zh: string, en: string): string {
  if (lang === 'zh') return zh
  if (lang === 'en') return en
  return `${zh}\n${en}`
}

/** Short inline form (used inside one line, so " / " instead of a line break). */
export function ts(lang: Lang, zh: string, en: string): string {
  if (lang === 'zh') return zh
  if (lang === 'en') return en
  return `${zh} / ${en}`
}

export const SKILLS: { id: SkillId; zh: string; en: string }[] = [
  { id: 'evidence', zh: '证据判断', en: 'Evidence judgement' },
  { id: 'perspective', zh: '观点辨析 / 多角度', en: 'Perspective taking' },
  { id: 'alternatives', zh: '替代方案生成', en: 'Generating alternatives' },
  { id: 'criteria', zh: '标准评价', en: 'Criteria-based evaluation' },
  { id: 'flexibility', zh: '认知灵活性', en: 'Cognitive flexibility' },
  { id: 'transfer', zh: '迁移应用', en: 'Transfer' },
  { id: 'inference', zh: '推断与追问', en: 'Inference & questioning' },
  { id: 'framing', zh: '框架与偏见识别', en: 'Framing & bias' },
]

export const TYPES: { id: ActivityType; zh: string; en: string }[] = [
  { id: 'debate', zh: '辩论 / 立场交换', en: 'Debate & stance swap' },
  { id: 'text', zh: '文本解剖', en: 'Text dissection' },
  { id: 'roleplay', zh: '角色扮演', en: 'Role-play' },
  { id: 'project', zh: '任务 / 项目', en: 'Task & project' },
  { id: 'game', zh: '游戏化竞赛', en: 'Game-based' },
  { id: 'writing', zh: '写作', en: 'Writing' },
  { id: 'discussion', zh: '小组讨论', en: 'Group discussion' },
]

export const LEVELS: { id: Level; zh: string; en: string }[] = [
  { id: 'A2', zh: 'A2 基础（初中）', en: 'A2 elementary' },
  { id: 'B1', zh: 'B1 中级（高中）', en: 'B1 intermediate' },
  { id: 'B2', zh: 'B2 中高级（高中进阶/大一）', en: 'B2 upper-intermediate' },
  { id: 'C1', zh: 'C1 高级（大学/雅思）', en: 'C1 advanced' },
]

export const CONSTRAINTS: { id: ConstraintId; zh: string; en: string }[] = [
  { id: 'largeClass', zh: '大班（40 人以上）', en: 'Large class (40+)' },
  { id: 'noDevice', zh: '无电子设备', en: 'No devices' },
  { id: 'groupWork', zh: '需要小组合作', en: 'Group work required' },
  { id: 'individualOutput', zh: '需要个人产出', en: 'Individual output' },
  { id: 'tightTime', zh: '时间很紧', en: 'Tight schedule' },
  { id: 'mixedLevel', zh: '水平差异大', en: 'Mixed ability' },
]

export const SKILL_LABEL: Record<SkillId, { zh: string; en: string }> = Object.fromEntries(
  SKILLS.map((s) => [s.id, { zh: s.zh, en: s.en }]),
) as Record<SkillId, { zh: string; en: string }>

export function skillLabel(id: SkillId, lang: Lang): string {
  const s = SKILL_LABEL[id]
  return ts(lang, s.zh, s.en)
}

export function levelLabel(id: Level, lang: Lang): string {
  const l = LEVELS.find((x) => x.id === id)!
  return ts(lang, l.zh, l.en)
}

export function levelBand(id: Level): { cefr: string; words: string; support: string } {
  switch (id) {
    case 'A2':
      return { cefr: 'A2', words: '60–90', support: 'high' }
    case 'B1':
      return { cefr: 'B1', words: '90–140', support: 'medium' }
    case 'B2':
      return { cefr: 'B2', words: '120–180', support: 'low' }
    default:
      return { cefr: 'C1', words: '160–240', support: 'minimal' }
  }
}

export const ui = {
  appName: 'Critical & Flexible Thinking Activity Designer',
  tagline: {
    zh: '把课本章节变成训练判断力与思维灵活性的课堂活动',
    en: 'Turn a textbook chapter into activities that train judgement and mental flexibility',
  },
  stepUpload: { zh: '上传章节', en: 'Upload chapter' },
  stepText: { zh: '核对文本', en: 'Check the text' },
  stepSettings: { zh: '设定课堂', en: 'Set the class' },
  stepResult: { zh: '生成活动', en: 'Generate' },
  generate: { zh: '生成活动方案', en: 'Generate activities' },
  regenerating: { zh: '生成中…', en: 'Generating…' },
  regenerate: { zh: '换一组', en: 'Shuffle' },
  sample: { zh: '加载示例章节', en: 'Load sample chapter' },
  copyAll: { zh: '导出 Markdown', en: 'Export Markdown' },
  copyOne: { zh: '复制活动', en: 'Copy activity' },
  rewrite: { zh: '换一个版本', en: 'Rewrite this' },
  clear: { zh: '清空', en: 'Clear' },
} as const
