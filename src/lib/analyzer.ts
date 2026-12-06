import type { ChapterAnalysis, ThemeHit } from '../types'

/* -------------------------------------------------------------------------- */
/*  Text preparation                                                          */
/* -------------------------------------------------------------------------- */

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const ABBREVIATIONS = ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.', 'St.', 'vs.', 'e.g.', 'i.e.', 'etc.', 'Jr.', 'Sr.']

/** Sentence splitter that survives common abbreviations and decimals. */
export function splitSentences(text: string): string[] {
  const protectedText = ABBREVIATIONS.reduce(
    (acc, abbr) => acc.split(abbr).join(abbr.replace('.', '\u0001')),
    text,
  )
  const chunks = protectedText
    .split(/(?<=[.!?。！？])\s+|\n+/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter((s) => s.length > 12)

  // Re-join fragments that were split after an abbreviation mid-sentence.
  const out: string[] = []
  for (const chunk of chunks) {
    const prev = out[out.length - 1]
    if (prev && /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|vs|e\.g|i\.e|etc)\.$/i.test(prev)) {
      out[out.length - 1] = `${prev} ${chunk}`
    } else {
      out.push(chunk)
    }
  }
  return out
}

const STOPWORDS = new Set(
  `a an the and or but if then than that this these those there here they them their theirs we our ours you your yours
  he him his she her hers it its i me my mine who whom whose which what when where why how not no nor so such as
  is are was were be been being am do does did done have has had having will would can could may might must shall should
  of in on at to from by with without for about into over under between among through during before after above below
  up down out off again more most some any all both each few many much other others another own same very just also too
  only even still yet because while although though since until unless however therefore moreover furthermore instead
  often sometimes always never usually really quite rather perhaps maybe probably actually especially particularly
  one two three first second third next last new old good bad big small long short high low different important
  said says say told tell asked think thought know knew feel felt want wanted need needs get got make made take took
  go went come came see seen look looked give gave find found use used work works way thing things something
  people person students student teacher teachers class school time day year years week month world life
  one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty sixty seventy eighty ninety
  hundred thousand million first second third percent
  monday tuesday wednesday thursday friday saturday sunday january february march april may june july august
  september october november december`
    .split(/\s+/)
    .filter(Boolean),
)

const CJK_STOP_CHARS = '的了是在和与就都而及等这那你我他她它们一个不没有也很会要对把被让还又或如果因为所以但'

const ENTITY_BLOCKLIST = new Set(
  `the a an i we you they he she it this that these those there here chapter unit lesson part section english
  mr mrs ms dr professor teacher student`
    .split(/\s+/)
    .filter(Boolean),
)

function isCjkHeavy(text: string): boolean {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  return cjk > latin * 0.5
}

export function countWords(text: string): number {
  if (isCjkHeavy(text)) return Math.round((text.match(/[\u4e00-\u9fff]/g) ?? []).length)
  return (text.match(/[A-Za-z0-9'’-]+/g) ?? []).length
}

/* -------------------------------------------------------------------------- */
/*  Key terms                                                                 */
/* -------------------------------------------------------------------------- */

function stem(word: string): string {
  if (word.length > 6 && word.endsWith('ing')) return word.slice(0, -3)
  if (word.length > 5 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 5 && word.endsWith('es')) return word.slice(0, -2)
  if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  if (word.length > 5 && word.endsWith('ed')) return word.slice(0, -2)
  return word
}

const NUMBER_WORD_LIST =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million'

const NUMBER_TOKEN = new RegExp(
  `^(?:${NUMBER_WORD_LIST})(?:-(?:one|two|three|four|five|six|seven|eight|nine))?$`,
)

function englishKeyTerms(text: string, limit: number): string[] {
  const tokens = (text.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) ?? []).filter(
    (w) => !STOPWORDS.has(w) && !NUMBER_TOKEN.test(w),
  )
  const freq = new Map<string, { count: number; surface: string }>()
  for (const token of tokens) {
    const key = stem(token)
    const entry = freq.get(key) ?? { count: 0, surface: token }
    entry.count += 1
    if (token.length > entry.surface.length) entry.surface = token
    freq.set(key, entry)
  }
  // Bigrams catch collocations such as "shopping mall" or "public space".
  const words = text.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) ?? []
  const bigrams = new Map<string, number>()
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i]
    const b = words[i + 1]
    if (STOPWORDS.has(a) || STOPWORDS.has(b)) continue
    if (a.length < 4 || b.length < 4) continue
    const phrase = `${a} ${b}`
    bigrams.set(phrase, (bigrams.get(phrase) ?? 0) + 1)
  }

  const singles = [...freq.entries()]
    .filter(([, v]) => v.count >= 2)
    .map(([, v]) => ({ term: v.surface, score: v.count + Math.min(v.surface.length, 12) * 0.4 }))
  const phrases = [...bigrams.entries()]
    .filter(([, c]) => c >= 2)
    .map(([term, c]) => ({ term, score: c * 2 + 2 }))

  const merged = [...phrases, ...singles].sort((x, y) => y.score - x.score)
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of merged) {
    const first = item.term.split(' ')[0]
    if (seen.has(item.term) || (item.term.includes(' ') && seen.has(first))) continue
    // A term that only ever appears capitalised is a proper noun (Bramford),
    // not a concept the activities can build on.
    if (!text.includes(item.term)) continue
    if (item.term.endsWith("'s") || item.term.endsWith('’s')) continue
    // "foot traffic" already covers the single word "traffic".
    if (result.some((r) => r.split(' ').includes(item.term))) continue
    seen.add(item.term)
    result.push(item.term)
    if (result.length >= limit) break
  }
  return result
}

function cjkKeyTerms(text: string, limit: number): string[] {
  const freq = new Map<string, number>()
  const chunks = text.match(/[\u4e00-\u9fff]+/g) ?? []
  for (const chunk of chunks) {
    for (let size = 2; size <= 3; size++) {
      for (let i = 0; i + size <= chunk.length; i++) {
        const gram = chunk.slice(i, i + size)
        if ([...gram].some((ch) => CJK_STOP_CHARS.includes(ch))) continue
        if (gram.length < 2) continue
        freq.set(gram, (freq.get(gram) ?? 0) + 1)
      }
    }
  }
  const grams = [...freq.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)
    .map(([g]) => g)
  return grams
    .filter((g) => !grams.some((other) => other !== g && other.includes(g) && other.length > g.length))
    .slice(0, limit)
}

export function extractKeyTerms(text: string, limit = 8): string[] {
  return isCjkHeavy(text) ? cjkKeyTerms(text, limit) : englishKeyTerms(text, limit)
}

/* -------------------------------------------------------------------------- */
/*  Themes                                                                    */
/* -------------------------------------------------------------------------- */

type ThemeDef = {
  id: string
  zh: string
  en: string
  words: string[]
  tensionZh: [string, string]
  tensionEn: [string, string]
}

const THEMES: ThemeDef[] = [
  {
    id: 'environment',
    zh: '环境与可持续发展',
    en: 'Environment & sustainability',
    words: ['climate', 'environment', 'pollution', 'forest', 'river', 'water', 'energy', 'recycle', 'waste', 'plastic', 'wildlife', 'carbon', 'green', '环境', '污染', '气候', '森林', '垃圾', '能源', '河'],
    tensionZh: ['发展', '保护'],
    tensionEn: ['development', 'conservation'],
  },
  {
    id: 'technology',
    zh: '科技与人的选择',
    en: 'Technology & human choice',
    words: ['technology', 'phone', 'smartphone', 'artificial', 'robot', 'internet', 'online', 'algorithm', 'screen', 'digital', 'device', 'app', '科技', '手机', '网络', '人工智能', '屏幕'],
    tensionZh: ['便利', '控制'],
    tensionEn: ['convenience', 'control'],
  },
  {
    id: 'education',
    zh: '教育与成长',
    en: 'Education & growth',
    words: ['school', 'student', 'teacher', 'learn', 'exam', 'homework', 'classroom', 'university', 'curriculum', 'grade', '学校', '学生', '老师', '教育', '课程', '作业'],
    tensionZh: ['分数', '成长'],
    tensionEn: ['scores', 'growth'],
  },
  {
    id: 'economy',
    zh: '经济与日常生活',
    en: 'Economy & everyday life',
    words: ['job', 'money', 'market', 'business', 'factory', 'salary', 'economy', 'shop', 'mall', 'customer', 'price', 'rent', '工作', '经济', '市场', '商店', '工资', '价格'],
    tensionZh: ['效率', '公平'],
    tensionEn: ['efficiency', 'fairness'],
  },
  {
    id: 'identity',
    zh: '身份、家庭与传承',
    en: 'Identity, family & tradition',
    words: ['family', 'mother', 'father', 'child', 'identity', 'home', 'generation', 'grandmother', 'tradition', 'culture', 'family', '家庭', '母亲', '传统', '文化', '身份'],
    tensionZh: ['传承', '改变'],
    tensionEn: ['tradition', 'change'],
  },
  {
    id: 'health',
    zh: '健康与生活方式',
    en: 'Health & lifestyle',
    words: ['health', 'food', 'sleep', 'exercise', 'diet', 'medicine', 'hospital', 'stress', 'sugar', '健康', '饮食', '医院', '压力', '睡眠'],
    tensionZh: ['自由', '自律'],
    tensionEn: ['freedom', 'self-discipline'],
  },
  {
    id: 'science',
    zh: '科学与求证',
    en: 'Science & evidence',
    words: ['science', 'experiment', 'research', 'species', 'data', 'theory', 'scientist', 'evidence', '科学', '实验', '研究', '数据', '证据'],
    tensionZh: ['确定', '不确定'],
    tensionEn: ['certainty', 'uncertainty'],
  },
  {
    id: 'media',
    zh: '媒体、叙事与真相',
    en: 'Media, narrative & truth',
    words: ['news', 'media', 'report', 'story', 'truth', 'fact', 'headline', 'source', 'journalist', 'rumour', 'rumor', '新闻', '媒体', '真相', '报道', '标题'],
    tensionZh: ['速度', '准确'],
    tensionEn: ['speed', 'accuracy'],
  },
  {
    id: 'community',
    zh: '社区与公共空间',
    en: 'Community & public space',
    words: ['town', 'city', 'community', 'council', 'neighbour', 'neighbor', 'village', 'street', 'park', 'public', 'resident', 'city', '社区', '小镇', '居民', '公园', '城市'],
    tensionZh: ['私人利益', '公共空间'],
    tensionEn: ['private interest', 'public space'],
  },
  {
    id: 'migration',
    zh: '流动、边界与归属',
    en: 'Migration, borders & belonging',
    words: ['travel', 'migrate', 'country', 'border', 'journey', 'abroad', 'refugee', 'passport', '旅行', '移民', '国家', '边境', '归属'],
    tensionZh: ['归属', '流动'],
    tensionEn: ['belonging', 'mobility'],
  },
]

function detectThemes(text: string): ThemeHit[] {
  const lower = text.toLowerCase()
  const hits: ThemeHit[] = []
  for (const theme of THEMES) {
    let score = 0
    for (const word of theme.words) {
      const matches = lower.split(word.toLowerCase()).length - 1
      score += matches
    }
    if (score > 0) hits.push({ id: theme.id, labelZh: theme.zh, labelEn: theme.en, score })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 3)
}

/* -------------------------------------------------------------------------- */
/*  Claim / evidence / contrast mining                                        */
/* -------------------------------------------------------------------------- */

const CLAIM_MARKERS = [
  'should', 'must', 'ought', 'need to', 'have to', 'has to', 'is important', 'it is clear', 'we believe',
  'i believe', 'argue', 'argues', 'claim', 'claims', 'the best', 'the worst', 'better than', 'worse than',
  'will', 'would', 'can change', 'must be', '应该', '必须', '认为', '主张', '最好', '更重要', '说明', '表明',
]

const EVIDENCE_MARKERS = [
  'because', 'according to', 'research', 'study', 'studies', 'survey', 'data', 'evidence', 'for example',
  'for instance', 'found that', 'shows that', 'percent', '%', 'statistics', 'report', 'experiment',
  '因为', '根据', '研究', '数据', '例如', '调查', '证据', '表明',
]

const CONTRAST_MARKERS = [
  'however', 'but ', 'although', 'though', 'on the other hand', 'whereas', 'yet ', 'instead', 'in contrast',
  'while ', 'nevertheless', '但是', '然而', '虽然', '另一方面', '相反', '不过',
]

const QUOTE_RE = /[“"]([^”"]{12,220})[”"]/g

function pickMarked(sentences: string[], markers: string[], limit: number): string[] {
  const out: string[] = []
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase()
    if (markers.some((m) => lower.includes(m))) {
      out.push(sentence)
      if (out.length >= limit) break
    }
  }
  return out
}

function extractQuotes(text: string): string[] {
  const quotes: string[] = []
  let match: RegExpExecArray | null
  const re = new RegExp(QUOTE_RE.source, 'g')
  while ((match = re.exec(text)) !== null) {
    const q = match[1].trim()
    if (q.split(/\s+/).length >= 2 && !quotes.includes(q)) quotes.push(q)
    if (quotes.length >= 4) break
  }
  return quotes
}

const NUMBER_WORDS = NUMBER_WORD_LIST

const NUMBER_SEQ = `(?:${NUMBER_WORDS})(?:[-\\s]+(?:and[-\\s]+)?(?:${NUMBER_WORDS}))*`

function extractNumbers(text: string): string[] {
  const digits =
    text.match(
      /\b\d[\d,.]*\s?(?:%|percent|million|billion|thousand|years?|months?|km|kg|people|students)?\b/gi,
    ) ?? []
  // The sample chapter spells numbers out ("seventy-four stalls"), and so do
  // many graded readers. Capture quantity + noun so activities can quote it.
  const spelled =
    text.match(
      new RegExp(
        `\\b${NUMBER_SEQ}\\s+(?:percent|per cent|years?|months?|people|residents|students|shops|jobs|stalls|cars|pounds|dollars|families|metres?|miles?|hours?)\\b`,
        'gi',
      ),
    ) ?? []
  return [
    ...new Set([...digits, ...spelled].map((m) => m.replace(/[.,;:]+$/, '').trim())),
  ].slice(0, 10)
}

const SENTENCE_STARTERS = new Set(
  `the a an in on at it this that these those but however when if for not every by after before two one three
  she he they we i my his her our their nobody some most less whatever what there and or so then as while
  although though because since until unless yet instead meanwhile later now still only even just also finally`
    .split(/\s+/)
    .filter(Boolean),
)

const CALENDAR = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/i

const PLACE_WORDS = /market|street|road|town|city|school|university|council|park|river|hospital|company|plaza|hall/i

function extractProperNouns(sentences: string[]): string[] {
  const counts = new Map<string, number>()
  for (const sentence of sentences) {
    const tokens = sentence.match(/\b[A-Z][a-z]{2,}(?:\s+(?:of\s+|the\s+)?[A-Z][a-z]{2,}){0,2}\b/g) ?? []
    tokens.forEach((raw, index) => {
      let token = raw
      // Strip a sentence-opening common word ("On", "Every", "In") instead of
      // discarding the name that follows it.
      if (index === 0 && token.includes(' ')) {
        const [head, ...rest] = token.split(' ')
        if (SENTENCE_STARTERS.has(head.toLowerCase())) token = rest.join(' ')
      } else if (index === 0 && SENTENCE_STARTERS.has(token.toLowerCase())) {
        return
      }
      if (!token) return
      const lower = token.toLowerCase()
      if (ENTITY_BLOCKLIST.has(lower) || CALENDAR.test(lower)) return
      counts.set(token, (counts.get(token) ?? 0) + 1)
      const parts = token.split(' ')
      if (parts.length === 2 && !PLACE_WORDS.test(parts[1])) {
        // "Priya Raman" and later just "Priya" should reinforce each other.
        counts.set(parts[0], (counts.get(parts[0]) ?? 0) + 1)
      }
    })
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t)
    .slice(0, 6)
}

const PERSON_MARKERS =
  /\b(said|says|say|asked|asks|told|tells|shrug\w*|sold|sells|point\w*|explain\w*|added|believe\w*|think\w*|laugh\w*|smil\w*|wrote|work\w*|runs?|ran|stood|walk\w*|arriv\w*|answer\w*|repl\w*|insist\w*|argue\w*|want\w*|need\w*|live\w*|teach\w*)\b/i

/**
 * Names that behave like characters: a proper noun must co-occur with a
 * speech/action verb in at least one sentence. This keeps places such as
 * "Ashwell Market" out of role-play activities.
 */
export function characterNames(names: string[], sentences: string[] = []): string[] {
  if (!sentences.length) return names.filter((n) => !PLACE_WORDS.test(n))
  const scored = names
    .filter((n) => !PLACE_WORDS.test(n))
    .map((n) => ({
      n,
      score: sentences.filter((s) => s.includes(n) && PERSON_MARKERS.test(s)).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.map((x) => x.n)
}

function buildGist(sentences: string[], keyTerms: string[], paragraphs: string[]): string {
  const scored = sentences
    .map((s, index) => {
      const lower = s.toLowerCase()
      const density = keyTerms.filter((t) => lower.includes(t.toLowerCase())).length
      return { s, index, score: density * 2 + Math.min(s.length / 120, 1.4) }
    })
    .sort((a, b) => b.score - a.score)
  const best = scored[0]?.s ?? paragraphs[0] ?? ''
  const trimmed = best.length > 220 ? `${best.slice(0, 217)}…` : best
  // Fall back to the opening paragraph when even the best sentence is tiny.
  return trimmed || (paragraphs[0] ?? '').slice(0, 220)
}

/* -------------------------------------------------------------------------- */
/*  Public API                                                                */
/* -------------------------------------------------------------------------- */

export function analyzeChapter(rawText: string): ChapterAnalysis {
  const text = normalizeText(rawText)
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
  const sentences = splitSentences(text)
  const cjk = isCjkHeavy(text)
  const words = countWords(text)
  const keyTerms = extractKeyTerms(text, 8)
  const themes = detectThemes(text)

  const primary = THEMES.find((t) => t.id === themes[0]?.id)
  const tension = primary
    ? {
        zh: primary.tensionZh,
        en: primary.tensionEn,
      }
    : keyTerms.length >= 2
      ? {
          zh: [keyTerms[0], keyTerms[1]] as [string, string],
          en: [keyTerms[0], keyTerms[1]] as [string, string],
        }
      : null

  const properNouns = extractProperNouns(sentences)

  return {
    text,
    wordCount: words,
    readingMinutes: Math.max(1, Math.round(words / (cjk ? 350 : 200))),
    sentences,
    paragraphs: paragraphs.length ? paragraphs : [text],
    keyTerms,
    properNouns,
    characters: characterNames(properNouns, sentences),
    numbers: extractNumbers(text),
    claims: pickMarked(sentences, CLAIM_MARKERS, 8),
    evidence: pickMarked(sentences, EVIDENCE_MARKERS, 8),
    contrasts: pickMarked(sentences, CONTRAST_MARKERS, 6),
    quotes: extractQuotes(text),
    themes,
    tension,
    gist: buildGist(sentences, keyTerms, paragraphs),
    isCjk: cjk,
  }
}

/** Total number of usable sentences — used to warn about very short texts. */
export function isTextUsable(text: string): boolean {
  return countWords(text) >= 60
}
