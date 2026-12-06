export type Lang = 'zh' | 'en' | 'bi'
export type Level = 'A2' | 'B1' | 'B2' | 'C1'

export type SkillId =
  | 'evidence'
  | 'perspective'
  | 'alternatives'
  | 'criteria'
  | 'flexibility'
  | 'transfer'
  | 'inference'
  | 'framing'

export type ActivityType =
  | 'debate'
  | 'text'
  | 'roleplay'
  | 'project'
  | 'game'
  | 'writing'
  | 'discussion'

export type ConstraintId =
  | 'largeClass'
  | 'noDevice'
  | 'groupWork'
  | 'individualOutput'
  | 'tightTime'
  | 'mixedLevel'

export interface Settings {
  level: Level
  /** Total class time in minutes. */
  duration: number
  /** How many activities to generate (3–5). */
  count: number
  types: ActivityType[]
  skills: SkillId[]
  lang: Lang
  constraints: ConstraintId[]
}

export interface Step {
  title: string
  detail: string
  /** Relative weight used to distribute the activity's minutes. */
  weight: number
}

export interface RubricRow {
  criterion: string
  /** Emerging / proficient / excellent descriptors. */
  levels: [string, string, string]
}

export interface Activity {
  id: string
  templateId: string
  kind: ActivityType
  name: string
  oneLiner: string
  /** Minutes allocated to this activity inside the total class time. */
  duration: number
  /** Concrete ties to the uploaded chapter: topic, names, key terms, quote. */
  chapterLink: string
  objectives: string[]
  skills: SkillId[]
  judgmentDesign: string
  flexibilityDesign: string
  materials: string[]
  steps: Step[]
  teacherPrompts: string[]
  grouping: string
  differentiation: string
  rubric: RubricRow[]
  compress: string[]
  extend: string[]
  anchorQuote?: string
  source: 'local' | 'llm'
}

export interface ThemeHit {
  id: string
  labelZh: string
  labelEn: string
  score: number
}

export interface ChapterAnalysis {
  text: string
  wordCount: number
  readingMinutes: number
  sentences: string[]
  paragraphs: string[]
  keyTerms: string[]
  properNouns: string[]
  /** Proper nouns that behave like people (co-occur with speech/action verbs). */
  characters: string[]
  numbers: string[]
  claims: string[]
  evidence: string[]
  contrasts: string[]
  quotes: string[]
  themes: ThemeHit[]
  /** The central tension in the chapter, e.g. development vs conservation. */
  tension: { zh: [string, string]; en: [string, string] } | null
  gist: string
  isCjk: boolean
}

export interface GenerateInput {
  text: string
  settings: Settings
  /** Changing the seed reshuffles anchors / variants. */
  seed?: number
}
