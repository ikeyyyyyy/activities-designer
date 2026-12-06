import type { Activity, Lang, Settings } from '../types'
import { stepMinutes, type GeneratedPlan } from './generator'
import { levelLabel, skillLabel } from './i18n'

/** Tables and single-line fields cannot hold raw newlines in Markdown. */
function inline(text: string): string {
  return text.replace(/\s*\n+\s*/g, ' / ')
}

/** Continuation lines of a list item must be indented by two spaces. */
function bullet(text: string): string {
  return `- ${text.replace(/\n/g, '\n  ')}`
}

function stepLines(activity: Activity): string[] {
  const minutes = stepMinutes(activity.steps, activity.duration)
  return activity.steps.map(
    (step, i) => `${i + 1}. **${inline(step.title)}**（${minutes[i]} min）— ${inline(step.detail)}`,
  )
}

export function activityToMarkdown(activity: Activity, lang: Lang, index?: number): string {
  const heading = index ? `## ${index}. ${activity.name}` : `## ${activity.name}`
  const lines: string[] = [
    heading,
    '',
    `> ${activity.oneLiner}`,
    '',
    `- **${lang === 'en' ? 'Time' : '适用时长'}**: ${activity.duration} min`,
    `- **${lang === 'en' ? 'Thinking skills' : '训练技能'}**: ${activity.skills.map((s) => skillLabel(s, lang)).join('、')}`,
    '',
    `### ${lang === 'en' ? 'Chapter link' : '对应章节内容'}`,
    inline(activity.chapterLink),
    '',
    `### ${lang === 'en' ? 'Objectives' : '教学目标'}`,
    ...activity.objectives.map(bullet),
    '',
    `### ${lang === 'en' ? 'Judgement design' : '判断力设计点'}`,
    inline(activity.judgmentDesign),
    '',
    `### ${lang === 'en' ? 'Flexibility design' : '思维灵活性设计点'}`,
    inline(activity.flexibilityDesign),
    '',
    `### ${lang === 'en' ? 'Materials' : '所需材料'}`,
    ...activity.materials.map(bullet),
    '',
    `### ${lang === 'en' ? 'Procedure' : '分步流程'}`,
    ...stepLines(activity),
    '',
    `### ${lang === 'en' ? 'Teacher prompts' : '教师引导问题'}`,
    ...activity.teacherPrompts.map(bullet),
    '',
    `### ${lang === 'en' ? 'Grouping' : '小组 / 个人安排'}`,
    inline(activity.grouping),
    '',
    `### ${lang === 'en' ? 'Differentiation' : '差异化建议'}`,
    inline(activity.differentiation),
    '',
    `### ${lang === 'en' ? 'Rubric' : '评价量规'}`,
    '',
    `| ${lang === 'en' ? 'Criterion' : '维度'} | ${lang === 'en' ? 'Emerging' : '仍在形成'} | ${lang === 'en' ? 'Proficient' : '熟练'} | ${lang === 'en' ? 'Excellent' : '出色'} |`,
    '| --- | --- | --- | --- |',
    ...activity.rubric.map(
      (r) =>
        `| ${inline(r.criterion)} | ${inline(r.levels[0])} | ${inline(r.levels[1])} | ${inline(r.levels[2])} |`,
    ),
    '',
    `### ${lang === 'en' ? 'Compress' : '时间压缩方案'}`,
    ...activity.compress.map(bullet),
    '',
    `### ${lang === 'en' ? 'Extend' : '时间扩展方案'}`,
    ...activity.extend.map(bullet),
    '',
  ]
  return lines.join('\n')
}

export function planToMarkdown(plan: GeneratedPlan, settings: Settings): string {
  const lang = settings.lang === 'en' ? 'en' : 'zh'
  const a = plan.analysis
  const header = [
    `# ${lang === 'en' ? 'Critical & Flexible Thinking Activity Plan' : '判断力与思维灵活性课堂活动方案'}`,
    '',
    `- ${lang === 'en' ? 'Student level' : '学生水平'}: ${levelLabel(settings.level, lang)}`,
    `- ${lang === 'en' ? 'Class time' : '课堂时长'}: ${settings.duration} min`,
    `- ${lang === 'en' ? 'Activities' : '活动数量'}: ${plan.activities.length}`,
    `- ${lang === 'en' ? 'Chapter words' : '章节词数'}: ${a.wordCount}`,
    `- ${lang === 'en' ? 'Key terms' : '课文关键词'}: ${a.keyTerms.join(', ') || '—'}`,
    `- ${lang === 'en' ? 'Generated' : '生成时间'}: ${new Date().toLocaleString()}`,
    '',
    `## ${lang === 'en' ? 'Chapter snapshot' : '文本分析摘要'}`,
    `> ${a.gist}`,
    '',
    `- ${lang === 'en' ? 'Themes' : '主题'}: ${a.themes.map((t) => (lang === 'en' ? t.labelEn : t.labelZh)).join('、') || '—'}`,
    `- ${lang === 'en' ? 'Figures' : '人物/实体'}: ${a.properNouns.join(', ') || '—'}`,
    `- ${lang === 'en' ? 'Core tension' : '核心张力'}: ${a.tension ? (lang === 'en' ? a.tension.en.join(' vs ') : a.tension.zh.join(' vs ')) : '—'}`,
    '',
    '---',
    '',
  ].join('\n')

  const body = plan.activities.map((act, i) => activityToMarkdown(act, lang, i + 1)).join('\n---\n\n')
  const footer = [
    '',
    '---',
    '',
    `> ${lang === 'en' ? 'Generated with Critical & Flexible Thinking Activity Designer. Please review and adapt before classroom use; you are responsible for the rights to the uploaded material.' : '由 Critical & Flexible Thinking Activity Designer 生成。请在课堂使用前自行审校与调整；上传材料的版权由使用者负责。'}`,
  ].join('\n')

  return header + body + footer
}
