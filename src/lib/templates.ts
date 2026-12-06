import type {
  Activity,
  ActivityType,
  ChapterAnalysis,
  ConstraintId,
  Lang,
  Level,
  SkillId,
  Step,
} from '../types'
import { tx } from './i18n'

/* -------------------------------------------------------------------------- */
/*  Shared building blocks                                                    */
/* -------------------------------------------------------------------------- */

export interface Ctx {
  a: ChapterAnalysis
  lang: Lang
  level: Level
  /** Minutes allocated to this activity. */
  duration: number
  /** Total class minutes (used for compress/extend suggestions). */
  total: number
  seed: number
  constraints: ConstraintId[]
  used: Set<string>
  t: (zh: string, en: string) => string
  s: (zh: string, en: string) => string
  pick: <T>(pool: T[], salt?: number) => T
  anchor: (pool: string[]) => string
  term: (index?: number) => string
  name: () => string
  tension: () => string
  has: (c: ConstraintId) => boolean
}

export interface Template {
  id: string
  kind: ActivityType
  skills: SkillId[]
  weight: number
  build: (ctx: Ctx) => Omit<Activity, 'id' | 'source'>
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  // Prefer cutting at a word boundary so quotations do not end mid-word.
  return `${lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut}…`
}

export function makeCtx(
  a: ChapterAnalysis,
  lang: Lang,
  level: Level,
  duration: number,
  total: number,
  seed: number,
  constraints: ConstraintId[],
  sharedUsed?: Set<string>,
): Ctx {
  const t = (zh: string, en: string) => tx(lang, zh, en)
  const s = (zh: string, en: string) => (lang === 'zh' ? zh : lang === 'en' ? en : `${zh} / ${en}`)
  const used = sharedUsed ?? new Set<string>()

  const pick = <T,>(pool: T[], salt = 0): T => {
    if (!pool.length) throw new Error('empty pool')
    return pool[Math.abs(seed + salt) % pool.length]
  }
  const anchor = (pool: string[]): string => {
    if (!pool.length) return ''
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(Math.abs(seed) + i) % pool.length]
      if (!used.has(candidate)) {
        used.add(candidate)
        return candidate
      }
    }
    return pool[0]
  }
  const term = (index = 0) => a.keyTerms[index] ?? (lang === 'en' ? 'this chapter' : '本章')
  const name = () => a.characters[0] ?? a.properNouns[0] ?? (lang === 'en' ? 'the narrator' : '叙述者')
  const tension = () => {
    if (!a.tension) return s('问题与选择', 'the problem and the choice')
    const pair = lang === 'en' ? a.tension.en : a.tension.zh
    return `${pair[0]} ↔ ${pair[1]}`
  }

  return {
    a,
    lang,
    level,
    duration,
    total,
    seed,
    constraints,
    used,
    t,
    s,
    pick,
    anchor,
    term,
    name,
    tension,
    has: (c) => constraints.includes(c),
  }
}

function levelHint(ctx: Ctx): string {
  switch (ctx.level) {
    case 'A2':
      return ctx.t(
        `A2 支持：发中英对照词表（本章关键词：${ctx.a.keyTerms.slice(0, 5).join(', ') || '核心名词'}），提供句型卡 “I think ___ because in the text ___.”；允许先用母语列 2 条观点，再译成 3 句英文。`,
        `A2 support: hand out a bilingual glossary (chapter keywords: ${ctx.a.keyTerms.slice(0, 5).join(', ') || 'core nouns'}) and the frame "I think ___ because in the text ___." Students may list two ideas in L1 first, then render three English sentences.`,
      )
    case 'B1':
      return ctx.t(
        `B1 支持：给 4 个句式开头（The text suggests… / This is partly true because… / However… / My evidence is…），但不给结论；每条理由后必须跟一处文本引用。`,
        `B1 support: offer four sentence starters (The text suggests… / This is partly true because… / However… / My evidence is…) but no conclusions; every reason must be followed by one textual reference.`,
      )
    case 'B2':
      return ctx.t(
        `B2 要求：只给任务卡；每条判断必须写成“证据 → 推断 → 限定条件”，并至少做一次反例检验。`,
        `B2 expectation: task card only; each judgement must be written as evidence → inference → qualification, with at least one counter-example check.`,
      )
    default:
      return ctx.t(
        `C1 要求：使用模糊限制语（may / might / it is likely that）区分“文本明说 / 文本暗示 / 我补充”，并对自己的判断做一次元反思（我为什么更容易相信这一种说法）。`,
        `C1 expectation: use hedges (may / might / it is likely that) to separate "stated / implied / added by me", and add one meta-reflection on why this reading felt more convincing.`,
      )
  }
}

function grouping(ctx: Ctx): string {
  const base = ctx.has('largeClass')
    ? ctx.s(
        '4–5 人一组，组内固定编号（1 记录、2 计时、3 发言人、4 质疑人、5 观察员）；教师只走动听 3 组，用“全班复述”代替逐组汇报。',
        'Groups of 4–5 with fixed roles (1 recorder, 2 timekeeper, 3 speaker, 4 challenger, 5 observer); the teacher listens to three groups only and uses whole-class retelling instead of group-by-group reporting.',
      )
    : ctx.has('groupWork')
      ? ctx.s('4 人小组，两人收集文本证据，两人提出反例，最后合并成一张海报。', 'Groups of four: two gather textual evidence, two generate counter-examples, then merge into one poster.')
      : ctx.s('两人配对（A/B 角色互换），最后与另一对交叉核对证据。', 'Pairs with A/B role swap, then cross-check evidence with another pair.')

  if (ctx.has('individualOutput')) {
    return ctx.t(
      `先独立写 3 分钟（不讨论），再进入小组交换；每组保留“个人版 + 小组修订版”两份产出。${base}`,
      `Three minutes of silent individual writing first, then share. Keep both the individual version and a revised group version. ${base}`,
    )
  }
  return base
}

function materials(ctx: Ctx, extra: string[]): string[] {
  const base = ctx.has('noDevice')
    ? [
        ctx.t('打印的主张卡 / 证据条（从本章原文裁剪）', 'Printed claim cards / evidence strips cut from the chapter'),
        ctx.t('A3 白纸与粗头马克笔', 'A3 paper and thick markers'),
        ctx.t('红 / 黄 / 绿三色反馈卡', 'Red / amber / green feedback cards'),
      ]
    : [
        ctx.t('投影或大屏展示本章关键句', 'Projector or screen for the chapter key sentences'),
        ctx.t('在线协作文档或共享白板（每组一个）', 'One shared doc or whiteboard per group'),
        ctx.t('红 / 黄 / 绿三色反馈卡（可用手写纸片）', 'Red / amber / green feedback cards (paper is fine)'),
      ]
  return [...base, ...extra]
}

function timePlans(ctx: Ctx, steps: Step[], duration: number, extraC?: string, extraE?: string) {
  const short = Math.max(8, Math.round(duration * 0.6))
  const long = Math.round(duration * 1.3)
  const mid = steps[1]?.title ?? steps[0]?.title ?? ''
  const last = steps[steps.length - 1]?.title ?? ''
  return {
    compress: [
      ctx.t(
        `压到 ${short} 分钟：把「${mid}」改为教师直接示范 1 个例子，小组只做 1 轮，不做全班汇报。`,
        `Compress to ${short} min: model one example yourself in "${mid}", run a single group round, skip whole-class reporting.`,
      ),
      ctx.t(
        `删掉书面产出，用 30 秒口头快答替代「${last}」；教师随机抽 3 人记录关键词即可。`,
        `Drop the written product; replace "${last}" with 30-second spoken answers and record keywords from three random students.`,
      ),
      ...(extraC ? [extraC] : []),
    ],
    extend: [
      ctx.t(
        `延长到 ${long} 分钟：在「${last}」后加一轮“反驳自己”——每组必须用本章另一处文本推翻自己最强的结论。`,
        `Extend to ${long} min: after "${last}" add a "refute yourself" round — each group must overturn its strongest conclusion using another passage from the chapter.`,
      ),
      ctx.t(
        '追加 5 分钟出声反思：哪一步让你的判断发生了改变？改变发生在证据、标准，还是立场？',
        'Add five minutes of think-aloud reflection: which step changed your judgement — the evidence, the criteria, or your stance?',
      ),
      ...(extraE ? [extraE] : []),
    ],
  }
}

const LOW_BANDS: [string, string][] = [
  [
    '尚未建立：判断停留在结论，说不出可指认的文本依据。',
    'Not yet: judgement stops at the conclusion, with no identifiable evidence from the text.',
  ],
  [
    '标准不稳定：能做出判断，但换一个例子结论就改变，说不清为什么。',
    'Unstable criteria: a judgement is made, but a different example changes it without explanation.',
  ],
  [
    '有反思意识，但还不能把反思转化成具体的修改动作。',
    'Reflective but unable to turn the reflection into a concrete revision.',
  ],
]

function rubric(ctx: Ctx, criteria: [string, string, string][]): Activity['rubric'] {
  return criteria.map(([criterion, mid, high], index) => ({
    criterion,
    levels: [
      ctx.s(LOW_BANDS[index][0], LOW_BANDS[index][1]),
      ctx.s(mid, mid),
      ctx.s(high, high),
    ] as [string, string, string],
  }))
}

const L = {
  objectives: (ctx: Ctx, items: [string, string][]) => items.map(([zh, en]) => ctx.t(zh, en)),
}

/* -------------------------------------------------------------------------- */
/*  1. Evidence court                                                         */
/* -------------------------------------------------------------------------- */

const evidenceCourt: Template = {
  id: 'evidence-court',
  kind: 'text',
  skills: ['evidence', 'criteria', 'inference'],
  weight: 1.15,
  build: (ctx) => {
    const claim = ctx.anchor(ctx.a.claims) || ctx.a.gist
    const evidence = ctx.anchor(ctx.a.evidence) || ctx.a.contrasts[0] || ctx.a.gist
    const term = ctx.term(0)
    const name = ctx.name()
    const steps: Step[] = [
      {
        title: ctx.s('亮出争点', 'Post the claim'),
        detail: ctx.t(
          `投影这句话：“${clip(claim, 180)}”。全班用拇指投票：同意 / 不同意 / 说不清，先不解释，把三种人数写在黑板角落。`,
          `Display this sentence: "${clip(claim, 180)}". Thumbs vote: agree / disagree / not sure — no explanations yet; record the three counts in a corner of the board.`,
        ),
        weight: 1,
      },
      {
        title: ctx.s('切分主张与证据', 'Sort claim vs evidence'),
        detail: ctx.t(
          `发下 4 条从本章剪出的句子（其中 1 条只是把主张换个说法，1 条是真正的证据）。小组标注 C（主张）/ E（证据）/ R（重复主张），并说明判断依据。`,
          `Hand out four sentences cut from the chapter (one merely restates the claim, one is real evidence). Groups label each C (claim) / E (evidence) / R (restatement) and state the reason.`,
        ),
        weight: 1.4,
      },
      {
        title: ctx.s('证据体检', 'Evidence health check'),
        detail: ctx.t(
          `用三条标准给每条证据打分 0–2：① 来源说清楚了吗？② 能被别人核查吗？③ 它支持的是整句主张，还是只支持一半？特别追问：“${clip(evidence, 140)}” 属于哪一档？`,
          `Score each piece of evidence 0–2 on three criteria: (1) is the source clear? (2) could someone check it? (3) does it support the whole claim or only half? Push hard on: "${clip(evidence, 140)}".`,
        ),
        weight: 1.6,
      },
      {
        title: ctx.s('两分钟法庭陈词', 'Two-minute court speeches'),
        detail: ctx.t(
          `两组各 90 秒，只能用本章文本内的材料，不許用“我觉得”。听众举牌：绿（被说服）/ 黄（动摇）/ 红（没被说服），并说出是哪一句让他们举的牌。`,
          `Two groups, 90 seconds each, using only material from the chapter — no "I feel". Listeners raise cards: green (convinced) / amber (shaken) / red (not convinced) and name the exact sentence that moved them.`,
        ),
        weight: 1.5,
      },
      {
        title: ctx.s('改判条件', 'Conditions for changing the verdict'),
        detail: ctx.t(
          `每人写一条“如果……这条证据就不成立”的条件，贴在墙上。教师挑 3 条，问：哪一条是本章没有提供信息的？这暴露了作者留下的空白。最后回看开头的拇指投票，人数变了吗？为什么？`,
          `Each student writes one condition: "If …, this evidence would fail." Post them. The teacher picks three and asks which one the chapter gives no information about — that is the author's silence. Re-run the thumb vote: did the counts change, and why?`,
        ),
        weight: 1.3,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('把第 4 步改为“书面一句话判决 + 一条理由”，省下口头陈词时间。', 'Turn step 4 into a one-sentence written verdict plus one reason to save speech time.'),
    )
    return {
      templateId: evidenceCourt.id,
      kind: evidenceCourt.kind,
      name: ctx.t(`证据法庭：${term} 的说法站得住吗？`, `Evidence Court: does the claim about ${term} hold up?`),
      oneLiner: ctx.t(
        `把本章的主张与证据分开摆，用可核查性而不是音量来裁决。`,
        'Separate the chapter’s claims from its evidence and judge by verifiability, not volume.',
      ),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `直接使用本章争点句：“${clip(claim, 150)}”，并围绕关键词「${term}」与人物「${name}」组织证据链。`,
        `Built on the chapter’s own claim: "${clip(claim, 150)}", anchored on the key term "${term}" and on ${name}.`,
      ),
      objectives: L.objectives(ctx, [
        ['区分“作者主张”与“支持主张的材料”，能指出哪一句只是换说法。', 'Distinguish a claim from the material supporting it, including restatements disguised as evidence.'],
        ['用来源、可核查性、覆盖范围三条标准评价证据强度。', 'Evaluate evidence strength with three criteria: source, checkability, scope.'],
        ['说出在什么条件下自己愿意改判。', 'State the conditions under which they would change their verdict.'],
      ]),
      skills: evidenceCourt.skills,
      judgmentDesign: ctx.t(
        '判断力训练点在“证据是否真的支持这句话”：学生必须逐条比对证据的覆盖范围与主张的强度，识别“用一个人/一次调查代替全部”的跳跃，并给出可核查性判断——这正是论证评估的核心动作。',
        'The judgement work sits in whether the evidence actually supports the sentence: students compare the scope of each piece of evidence with the strength of the claim, catch the leap from one case to all cases, and rate checkability — the core move of argument evaluation.',
      ),
      flexibilityDesign: ctx.t(
        '同一批证据会被分到不同立场的小组，学生必须在新立场下重新解释同一句话；最后的“改判条件”把结论变成可撤销的，训练“我可能错”的思维习惯。',
        'The same evidence set is assigned to groups defending different positions, so students must re-interpret identical sentences from a new stance; the closing "conditions for changing my verdict" makes conclusions revisable, training the habit of "I could be wrong".',
      ),
      materials: materials(ctx, [
        ctx.t('4 条剪自本章的句子条（含 1 条伪证据）', 'Four sentence strips from the chapter (including one pseudo-evidence)'),
        ctx.t('证据评分表（0–2 × 3 条标准）', 'Evidence scoring sheet (0–2 × 3 criteria)'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('这句话是“作者相信的”，还是“作者证明了的”？两者差在哪里？', 'Is this something the author believes, or something the author has shown? What is the difference?'),
        ctx.t(`如果删掉「${clip(evidence, 60)}」，主张还剩下什么支撑？`, `If we delete "${clip(evidence, 60)}", what support is left for the claim?`),
        ctx.t('什么样的新信息会让你改变判断？请说得具体到“谁、在哪里、做了什么”。', 'What new information would change your mind? Be specific: who, where, did what.'),
        ctx.t(`本章有没有为「${name}」以外的声音提供证据？`, `Does the chapter offer evidence from anyone other than ${name}?`),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层学生负责“找原句 + 标 C/E”，B 层负责把证据与主张连成一句话，C 层负责写改判条件；三层共用一张评分表。',
        'Differentiation: Layer A finds the exact sentence and labels C/E, Layer B writes the evidence-to-claim link, Layer C writes the conditions for changing the verdict; all three layers share one scoring sheet.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('主张/证据区分', 'Claim vs evidence'),
          ctx.s('能把多数句子正确归类，个别“换说法”的伪证据需要提示。', 'Classifies most sentences correctly; needs a hint for restatements posing as evidence.'),
          ctx.s('能准确指出伪证据，并说明它为什么不算证据。', 'Identifies the pseudo-evidence and explains why it does not count.'),
        ],
        [
          ctx.s('证据强度', 'Evidence strength'),
          ctx.s('能说出“证据不够”，但理由停留在“太少了”。', 'Can say the evidence is thin, but the reason stays at "too little".'),
          ctx.s('能用来源/可核查/覆盖范围三条标准中的至少两条说明强弱。', 'Uses at least two of source / checkability / scope to explain strength.'),
        ],
        [
          ctx.s('改判条件', 'Revisability'),
          ctx.s('写出的条件很笼统，如“如果有新证据”。', 'Writes a vague condition such as "if there is new evidence".'),
          ctx.s('条件具体可操作，且指向本章未提供的信息。', 'Condition is specific, actionable, and points to information the chapter does not provide.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(claim, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  2. Stance switch                                                          */
/* -------------------------------------------------------------------------- */

const stanceSwitch: Template = {
  id: 'stance-switch',
  kind: 'debate',
  skills: ['perspective', 'flexibility', 'evidence'],
  weight: 1.0,
  build: (ctx) => {
    const tension = ctx.tension()
    const claim = ctx.anchor(ctx.a.claims) || ctx.a.gist
    const contrast = ctx.anchor(ctx.a.contrasts) || claim
    const term = ctx.term(0)
    const steps: Step[] = [
      {
        title: ctx.s('抽签定立场', 'Draw your stance'),
        detail: ctx.t(
          `每组抽到“支持”或“反对”本章立场「${tension}」的卡片。先写 2 条理由，但必须各配一处原文（页码或原句前 6 个词），否则不计分。`,
          `Each group draws a card for or against the chapter’s tension "${tension}". Write two reasons, each with a textual anchor (page number or the first six words of a sentence) — unanchored reasons do not score.`,
        ),
        weight: 1.2,
      },
      {
        title: ctx.s('第一次交锋', 'Round one'),
        detail: ctx.t(
          `A 组说 60 秒，B 组只能做一件事：把对方最强的一条理由复述到对方点头。复述不出来，就说明没听懂，不得反驳。`,
          `Group A speaks for 60 seconds; Group B may only restate A’s strongest reason until A nods. No rebuttal until the restatement is accepted.`,
        ),
        weight: 1.5,
      },
      {
        title: ctx.s('强制换边', 'Forced swap'),
        detail: ctx.t(
          `交换立场卡，用本步的全部时间为刚才自己反对的立场找证据。教师追问：本章哪一句最容易被用来支持这个你不同意的立场？（提示：看「${clip(contrast, 90)}」）`,
          `Swap cards and spend this whole step finding evidence for the position you just attacked. The teacher asks: which sentence in this chapter is easiest to use for the view you dislike? (Hint: look at "${clip(contrast, 90)}".)`,
        ),
        weight: 1.8,
      },
      {
        title: ctx.s('最难的那一点', 'The hardest point'),
        detail: ctx.t(
          `每组写下“对方最难的质疑”，贴到黑板；全班投票选出最难回答的一条，一起找文本依据，找不到就承认“本章没有回答”。`,
          `Each group writes the hardest question from the other side and posts it. The class votes for the hardest one, hunts for textual support, and if there is none, says so: "the chapter does not answer this."`,
        ),
        weight: 1.4,
      },
      {
        title: ctx.s('让步式收尾', 'Concession close'),
        detail: ctx.t(
          `个人写 60 词：“我仍然倾向于……，因为我最难反驳的一点是……，但如果……我会重新考虑。”必须包含一处让步，不许用 but 开头的反驳。`,
          `Each student writes 60 words: "I still lean towards … because the point I find hardest to answer is …, but if …, I would reconsider." One concession is mandatory; no rebuttal starting with "but".`,
        ),
        weight: 1.1,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('只保留一次换边，把「最难的那一点」改成教师口述 1 个质疑，省 6 分钟。', 'Keep one swap only and turn "the hardest point" into one teacher-voiced challenge to save six minutes.'),
    )
    return {
      templateId: stanceSwitch.id,
      kind: stanceSwitch.kind,
      name: ctx.t(`换边辩论：${tension}`, `Swap-Side Debate: ${tension}`),
      oneLiner: ctx.t('被迫为自己不同意的立场辩护，再用让步句收回自己的判断。', 'Defend the view you disagree with, then take your own judgement back with a concession.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `围绕本章的核心张力「${tension}」与主张句“${clip(claim, 130)}”展开，反方必须回到原文找依据。`,
        `Centred on the chapter’s tension "${tension}" and its claim "${clip(claim, 130)}"; the opposing side must return to the text for support.`,
      ),
      objectives: L.objectives(ctx, [
        ['能为一个自己不同意的立场找到文本依据。', 'Find textual support for a position they personally reject.'],
        ['能准确复述对方最强论点，而不是打倒一个稻草人。', 'Restate the opponent’s strongest point instead of attacking a straw man.'],
        ['能用“让步 + 条件”表达自己的最终判断。', 'Express a final judgement using concession plus condition.'],
      ]),
      skills: stanceSwitch.skills,
      judgmentDesign: ctx.t(
        `判断力体现在“论证质量不取决于我是否同意”：学生要给反方找证据、要判断哪条理由最难反驳，还要区分“文本支持”与“文本没提」。`,
        'Judgement is separated from agreement: students must source evidence for the other side, rank which objection is hardest to answer, and distinguish "the text supports it" from "the text is silent".',
      ),
      flexibilityDesign: ctx.t(
        '强制换边是核心机制：同一组证据在 3 分钟内被重新编排到相反立场，学生体验到“立场可变、证据不变”，这是认知灵活性的直接训练。',
        'The forced swap is the mechanism: within three minutes the same evidence is reorganised behind the opposite conclusion, so students experience "stance moves, evidence stays" — direct training in cognitive flexibility.',
      ),
      materials: materials(ctx, [
        ctx.t('立场卡（支持 / 反对各 8 张）', 'Stance cards (eight "for", eight "against")'),
        ctx.t('“文本依据”记录条（每组 6 张）', 'Textual-anchor slips (six per group)'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('你能用一句话说出对方最强的理由吗？说出后请对方判断你有没有说歪。', 'Can you state the other side’s strongest reason in one sentence? Let them judge whether you distorted it.'),
        ctx.t(`本章作者在「${term}」上有没有明显的偏向？哪几个词暴露了偏向？`, `Does the author lean on "${term}"? Which words give the leaning away?`),
        ctx.t('你的理由是在解释文本，还是在解释你自己的经历？', 'Is your reason explaining the text, or explaining your own experience?'),
        ctx.t('如果必须删掉你的一条理由，你删哪条？为什么它最弱？', 'If you had to drop one of your reasons, which goes — and why is it the weakest?'),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：给 A 层“立场—理由—原句”三栏表；B 层增加“对方可能的反击”一栏；C 层要求标出自己论证中的假设（assumption）。',
        'Differentiation: Layer A gets a three-column table (stance–reason–quotation); Layer B adds a "likely counter-attack" column; Layer C must label the assumptions inside their own argument.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('换边后的论证', 'Argument after the swap'),
          ctx.s('能说出 1 条理由，但引用的原文与理由关系较弱。', 'Offers one reason, but the quotation is loosely connected.'),
          ctx.s('理由与原文紧密对应，且能指出该原文的局限。', 'Reason and quotation match closely, and the limitation of that quotation is named.'),
        ],
        [
          ctx.s('复述对方', 'Steelmanning'),
          ctx.s('复述时加入了自己的评价，对方不认。', 'The restatement smuggles in evaluation; the other side rejects it.'),
          ctx.s('复述准确到对方点头，并能指出其最强的一环。', 'Restatement is accurate enough for a nod, and the strongest link is identified.'),
        ],
        [
          ctx.s('让步与限定', 'Concession & hedging'),
          ctx.s('有让步句，但和结论没有真正连起来。', 'A concession exists but is not connected to the conclusion.'),
          ctx.s('让步改变了结论的强度或条件，而非装饰。', 'The concession changes the strength or conditions of the conclusion rather than decorating it.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(claim, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  3. Variable lab                                                           */
/* -------------------------------------------------------------------------- */

const variableLab: Template = {
  id: 'variable-lab',
  kind: 'discussion',
  skills: ['alternatives', 'flexibility', 'transfer'],
  weight: 0.95,
  build: (ctx) => {
    const cause = ctx.anchor(ctx.a.evidence) || ctx.a.gist
    const contrast = ctx.anchor(ctx.a.contrasts) || ctx.a.gist
    const term = ctx.term(0)
    const steps: Step[] = [
      {
        title: ctx.s('画出因果链', 'Map the causal chain'),
        detail: ctx.t(
          `用三个箭头写出本章的核心因果链：因为 ___ → 所以 ___ → 最终 ___。起始句用：“${clip(cause, 150)}”。小组互相检查：哪一步是文本明说的，哪一步是自己补的？`,
          `Draw the chapter’s causal chain with three arrows: because ___ → so ___ → finally ___. Start from: "${clip(cause, 150)}". Groups check each other: which link is stated, which one did we invent?`,
        ),
        weight: 1.4,
      },
      {
        title: ctx.s('抽一张变量卡', 'Draw a variable card'),
        detail: ctx.t(
          `五张卡：换人（把「${ctx.name()}」换成另一个人）/ 换时间（提前或推后十年）/ 换资源（钱减半）/ 换规则（禁止某种做法）/ 换信息（多一条相反的证据）。每组抽一张，只改这一个变量。`,
          `Five cards: change the person (replace ${ctx.name()}), the time (ten years earlier or later), the resources (half the money), the rules (ban one practice), or the information (add one contrary piece of evidence). Each group draws one and changes only that variable.`,
        ),
        weight: 1.2,
      },
      {
        title: ctx.s('两种后果', 'Two consequences'),
        detail: ctx.t(
          `写下两种可能后果，必须一正一负，并各标一句依据：是文本线索（L）、常识（K），还是推测（G）。只有 G 的预测要被追问“凭什么”。`,
          `Write two possible consequences — one positive, one negative — each tagged L (textual clue), K (common knowledge), or G (guess). Predictions tagged only G must answer "on what grounds?".`,
        ),
        weight: 1.8,
      },
      {
        title: ctx.s('最小改动，最大后果', 'Smallest change, largest effect'),
        detail: ctx.t(
          `组内选出“改动最小但后果最大”的那一个，写成一句：只要 ___ 变了，___ 就会跟着变，因为 ___。对照原文「${clip(contrast, 110)}」，看作者是否暗示过这个变量。`,
          `Pick the "smallest change, largest effect" option and write: if only ___ changed, ___ would follow, because ___. Compare with "${clip(contrast, 110)}" to see whether the author hints at that variable.`,
        ),
        weight: 1.6,
      },
      {
        title: ctx.s('回到现实', 'Back to now'),
        detail: ctx.t(
          `把这条因果链套到一个真实场景（本校、本社区、最近新闻），写出“哪里相同、哪里不同”。不同的那一处，往往就是本章不能直接照搬的地方。`,
          `Apply the chain to a real situation (your school, your neighbourhood, a recent news story) and write where it matches and where it differs. The mismatch is usually where the chapter cannot be copied directly.`,
        ),
        weight: 1.4,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('只做“换人”与“换规则”两张卡，把第 4 步改为口头 1 分钟，省 7 分钟。', 'Use only the person and rules cards, and turn step 4 into a one-minute spoken report to save seven minutes.'),
    )
    return {
      templateId: variableLab.id,
      kind: variableLab.kind,
      name: ctx.t(`变量实验室：如果「${term}」的条件变了`, `Variable Lab: if the conditions around ${term} changed`),
      oneLiner: ctx.t('只改一个变量，推演两种后果，再检验哪一步是自己的猜测。', 'Change one variable, project two consequences, then audit which step was your own guess.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `因果起点取自本章：“${clip(cause, 140)}”；对照组使用本章的转折句，避免把推论说成原文。`,
        `The causal starting point is the chapter’s own: "${clip(cause, 140)}"; the contrast sentence keeps inferences from being passed off as the text.`,
      ),
      objectives: L.objectives(ctx, [
        ['能把本章的因果链拆成“明说 / 推断”两部分。', 'Split the chapter’s causal chain into stated and inferred links.'],
        ['能生成至少两种方向相反的后果，并说明依据类型。', 'Generate at least two opposite consequences and label the type of grounding.'],
        ['能判断本章结论在什么条件下不适用。', 'Judge the conditions under which the chapter’s conclusion stops applying.'],
      ]),
      skills: variableLab.skills,
      judgmentDesign: ctx.t(
        '判断力训练在“依据分级”：同样一句预测，标 L / K / G 后强度完全不同；学生要学会把“文本说的”与“我推的”分开，这是防止过度解读的关键。',
        'Judgement is trained through evidence grading: the same prediction carries different weight once tagged L / K / G. Students learn to separate "the text says" from "I infer", the key safeguard against over-reading.',
      ),
      flexibilityDesign: ctx.t(
        '一正一负的双向推演强制学生离开单一结局；换变量卡让同一文本生成多条可能路径，最后再收回现实检验，训练“发散—收敛”的切换。',
        'The one-positive/one-negative rule forces students off a single ending; variable cards multiply possible paths from one text, and the reality check pulls them back — training the dive-and-converge switch.',
      ),
      materials: materials(ctx, [
        ctx.t('五张变量卡（人 / 时间 / 资源 / 规则 / 信息）', 'Five variable cards (person / time / resources / rules / information)'),
        ctx.t('因果链图纸（三个箭头格）', 'Causal-chain sheet with three arrow boxes'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('这一步是本章写的，还是你补的？请指出原句。', 'Is this step written in the chapter, or added by you? Point to the sentence.'),
        ctx.t('如果后果完全相反，需要什么条件？这个条件现实吗？', 'What would be needed for the opposite outcome? Is that condition realistic?'),
        ctx.t('两个后果里，哪一个更容易被证据支持？为什么另一个更像故事？', 'Which consequence is better supported, and why does the other feel more like a story?'),
        ctx.t(`作者为什么没有讨论「${term}」的这个变量？是没想到，还是不想说？`, `Why does the author not discuss this variable of "${term}" — unnoticed, or avoided?`),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层只做“换人”卡并用句型 “If ___, then ___.”；B 层做两卡对比；C 层要求给出“反事实的边界”，即该推演在什么意义上不成立。',
        'Differentiation: Layer A uses only the person card with "If ___, then ___."; Layer B compares two cards; Layer C must state the limits of the counterfactual — in what sense the projection fails.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('因果拆分', 'Causal mapping'),
          ctx.s('能画出链条，但把推断当成原文。', 'Draws the chain but presents inference as text.'),
          ctx.s('每一步都标注 L/K/G，且标注基本准确。', 'Every link is tagged L/K/G and the tags are mostly accurate.'),
        ],
        [
          ctx.s('替代方案', 'Alternatives'),
          ctx.s('只给出一个方向，另一个方向很勉强。', 'Only one direction is developed; the other is perfunctory.'),
          ctx.s('两个方向都具体，且能说出各自成立的条件。', 'Both directions are concrete, with the conditions under which each holds.'),
        ],
        [
          ctx.s('现实检验', 'Reality check'),
          ctx.s('能说出相似处，但说不出差异。', 'Names similarities but not differences.'),
          ctx.s('能指出本章不可照搬的那一处，并解释原因。', 'Identifies exactly where the chapter cannot be transferred, and why.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(cause, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  4. Cut & justify                                                          */
/* -------------------------------------------------------------------------- */

const cutJustify: Template = {
  id: 'cut-and-justify',
  kind: 'text',
  skills: ['criteria', 'evidence', 'inference'],
  weight: 0.95,
  build: (ctx) => {
    const quote = ctx.anchor(ctx.a.quotes) || ctx.a.gist
    const term = ctx.term(0)
    const steps: Step[] = [
      {
        title: ctx.s('给段落编号', 'Number the paragraphs'),
        detail: ctx.t(
          `把本章正文按自然段编号（本章共 ${ctx.a.paragraphs.length} 段）。每组认领 1–2 段，任务不是“欣赏”，而是“证明它可以被删掉”。`,
          `Number the paragraphs (this chapter has ${ctx.a.paragraphs.length}). Each group claims one or two — and the task is not appreciation but proving the paragraph can be cut.`,
        ),
        weight: 1,
      },
      {
        title: ctx.s('删掉它，损失什么', 'What breaks if we cut it'),
        detail: ctx.t(
          `用三栏记录：信息损失（读者不知道什么了）/ 情感损失（语气变了吗）/ 结构损失（后文哪一句接不上了）。三栏都必须写到具体句子。`,
          `Keep three columns: information lost (what would readers no longer know?), feeling lost (does the tone shift?), structure lost (which later sentence stops connecting?). Every cell needs a specific sentence.`,
        ),
        weight: 1.8,
      },
      {
        title: ctx.s('找不可替代的一句', 'The irreplaceable sentence'),
        detail: ctx.t(
          `在段中找 1 句“删了就补不回来”的话，写清它承担的功能（给证据 / 转场 / 定调 / 留白）。参考本章这一句：“${clip(quote, 150)}”。`,
          `Find one sentence in the paragraph that cannot be replaced, and name its job (evidence / transition / tone / silence). Use this chapter sentence as a reference: "${clip(quote, 150)}".`,
        ),
        weight: 1.7,
      },
      {
        title: ctx.s('用标准投票', 'Vote with criteria'),
        detail: ctx.t(
          `每组把自己那段标成“可删 / 可压缩 / 必留”，并给出所用标准。全班用同一套标准复核：如果两组用了不同标准，先统一标准再投票。`,
          `Each group labels its paragraph "cut / compress / keep" and states the criterion used. The class re-checks with one shared criterion — if two groups used different ones, agree on criteria before voting.`,
        ),
        weight: 1.5,
      },
      {
        title: ctx.s('改写一句，让它可删', 'Make one sentence cuttable'),
        detail: ctx.t(
          `把「必留」段中的一句话改写成“可删”的版本（合并进上一句、改成例子、或移到脚注），对比两版：信息一样吗？节奏变了吗？这说明“必要性”取决于什么？`,
          `Rewrite one sentence from a "keep" paragraph into a cuttable version (merge it upward, turn it into an example, move it to a footnote). Compare: same information? same rhythm? What does this reveal about "necessity"?`,
        ),
        weight: 1.4,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('每组只处理 1 段，跳过第 5 步的改写，全班只做口头对比，省 8 分钟。', 'Give each group a single paragraph and skip the rewrite in step 5, doing the comparison orally, to save eight minutes.'),
    )
    return {
      templateId: cutJustify.id,
      kind: cutJustify.kind,
      name: ctx.t(`删段手术：这一段能不能删？`, 'Paragraph Surgery: can this paragraph be cut?'),
      oneLiner: ctx.t('先证明可以删，再找出删不掉的那一句——必要性是被论证出来的。', 'First argue for cutting it, then find the sentence that resists — necessity has to be argued, not assumed.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `以本章第 2 段与这句“${clip(quote, 120)}”为手术对象；所有判断必须回到具体段落，不允许说“这段很重要”而不指出重要在哪。`,
        `Operating on paragraph 2 of the chapter and on "${clip(quote, 120)}"; every judgement must return to a specific paragraph — "this part is important" is not allowed without saying where.`,
      ),
      objectives: L.objectives(ctx, [
        ['能用信息 / 情感 / 结构三类损失说明一段文字的作用。', 'Explain a paragraph’s function through information, feeling and structure losses.'],
        ['能区分“我喜欢这句”与“这句不可替代”。', 'Distinguish "I like this sentence" from "this sentence is irreplaceable".'],
        ['能在统一标准下与同伴达成判断。', 'Reach a judgement with peers under a shared criterion.'],
      ]),
      skills: cutJustify.skills,
      judgmentDesign: ctx.t(
        '判断力训练点是“必要性的举证责任”：学生先被要求证明可删，再被迫承认某些句子删不掉；正反两次举证让“重要”从感觉变成可检验的主张。',
        'The judgement work is the burden of proof for necessity: students must first argue for deletion, then are forced to concede that some sentences resist it. Arguing both ways turns "important" from a feeling into a testable claim.',
      ),
      flexibilityDesign: ctx.t(
        '第 5 步要求把“必留句”改成“可删句”，同一内容换一种写法后必要性发生变化——学生看到“必要性依赖语境与写法”，而不是句子的固有属性。',
        'Step 5 asks students to rewrite a "must-keep" sentence into a cuttable one: the same content, a different necessity. Students see that necessity depends on context and phrasing, not on an inherent property of the sentence.',
      ),
      materials: materials(ctx, [
        ctx.t('本章正文打印件（行距放大，便于划线）', 'Printed chapter with wide line spacing for annotation'),
        ctx.t('三栏损失表（信息 / 情感 / 结构）', 'Three-column loss sheet (information / feeling / structure)'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('如果删掉这段，读者会少知道一件什么事？请说出那件事。', 'If this paragraph went, what would readers no longer know? Name that one thing.'),
        ctx.t(`「${term}」在这段里承担的是信息，还是气氛？`, `Does "${term}" carry information here, or atmosphere?`),
        ctx.t('你说“很重要”，是因为它写得好，还是因为后文需要它？', 'You say it matters — because it is well written, or because later paragraphs need it?'),
        ctx.t('两版文字信息相同，为什么一版可删、一版不可删？', 'Both versions carry the same information; why is one cuttable and the other not?'),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层只填“信息损失”栏并圈出关键词；B 层补齐三栏；C 层追加“如果作者删了这段，他可能想隐藏什么”。',
        'Differentiation: Layer A fills only the information column and circles keywords; Layer B completes all three columns; Layer C adds "if the author had cut this, what might they be hiding?".',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('损失分析', 'Loss analysis'),
          ctx.s('能说出信息损失，情感与结构两栏空泛。', 'Information loss is named; feeling and structure stay vague.'),
          ctx.s('三类损失都指向具体句子，且能排序轻重。', 'All three losses point to specific sentences and are ranked by weight.'),
        ],
        [
          ctx.s('标准一致性', 'Criteria consistency'),
          ctx.s('投票时换了标准，前后不一致。', 'The criterion shifts during voting.'),
          ctx.s('全组使用同一标准，并能说明为何不用另一条。', 'One criterion is used throughout, with a reason for rejecting the alternative.'),
        ],
        [
          ctx.s('改写与反思', 'Rewrite & reflection'),
          ctx.s('改写后信息丢失，无法比较。', 'The rewrite loses information, so no comparison is possible.'),
          ctx.s('改写在保留信息的同时改变了必要性，并能解释原因。', 'The rewrite keeps the information while changing its necessity, and the reason is explained.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(quote, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  5. Silent voices                                                          */
/* -------------------------------------------------------------------------- */

const silentVoices: Template = {
  id: 'silent-voices',
  kind: 'roleplay',
  skills: ['perspective', 'inference', 'framing'],
  weight: 0.95,
  build: (ctx) => {
    const cast = ctx.a.characters.length ? ctx.a.characters : ctx.a.properNouns
    const names = cast.slice(0, 3)
    const name = names[0] ?? ctx.name()
    const contrast = ctx.anchor(ctx.a.contrasts) || ctx.a.gist
    const term = ctx.term(0)
    const steps: Step[] = [
      {
        title: ctx.s('谁在说话，谁没说话', 'Who speaks, who is silent'),
        detail: ctx.t(
          `两列表：出场并有台词/观点的人（${names.join(', ') || name}）；被提到但没有发言的人（顾客、邻居、孩子、工人、读者……）。第二列必须写出“他们为什么沉默”的三种可能。`,
          `Two columns: people who appear and speak (${names.join(', ') || name}); people mentioned but never heard (customers, neighbours, children, workers, readers…). For the second column, write three possible reasons for their silence.`,
        ),
        weight: 1.5,
      },
      {
        title: ctx.s('给沉默者一句台词', 'Give a silent figure one line'),
        detail: ctx.t(
          `选一个沉默者，写一句他/她最可能说的话，必须用本章的一个关键词（如「${term}」），并注明“这句依据的是文本哪一处”。`,
          `Choose one silent figure and write the line they would most likely say, using one key term from the chapter (e.g. "${term}"), and note which part of the text licenses it.`,
        ),
        weight: 1.7,
      },
      {
        title: ctx.s('热座三轮', 'Three hot-seat rounds'),
        detail: ctx.t('三人坐“热座”扮演沉默者，全班只能问“你当时看到/听到了什么”，不能问“你觉得作者说得对吗”。每轮 2 分钟。', 'Three students sit in the hot seat as silent figures. The class may only ask "what did you see or hear?", never "do you agree with the author?". Two minutes per round.'),
        weight: 1.8,
      },
      {
        title: ctx.s('作者为什么没写', 'Why the author left them out'),
        detail: ctx.t(
          `回到文本找线索：“${clip(contrast, 130)}”。讨论三种解释：篇幅限制 / 视角限制 / 立场选择。哪一种最可能？需要什么证据才能确认？`,
          `Return to the text: "${clip(contrast, 130)}". Debate three explanations — space limits, narrative viewpoint, or authorial choice. Which is most likely, and what evidence would confirm it?`,
        ),
        weight: 1.6,
      },
      {
        title: ctx.s('补写 60 词', 'Write the missing 60 words'),
        detail: ctx.t(
          `用沉默者的口吻补写 60 词，要求：不改变本章事实，只改变“谁在讲”。写完后与原文并读，标出语气差异最大的一个词。`,
          `Write 60 words in the silent figure’s voice: do not change the facts, only who is telling them. Read it alongside the original and mark the one word where the tone shifts most.`,
        ),
        weight: 1.4,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('热座减为 1 轮，第 5 步改为口头 3 句，省 7 分钟。', 'Cut the hot seat to one round and make step 5 three spoken sentences to save seven minutes.'),
    )
    return {
      templateId: silentVoices.id,
      kind: silentVoices.kind,
      name: ctx.t(`沉默者圆桌：谁没有在这章里说话？`, 'Silent Voices Roundtable: who never gets to speak?'),
      oneLiner: ctx.t('为文本里被提到却没有声音的人代言，并追问作者为何沉默。', 'Speak for the people mentioned but never heard, then ask why the author stays silent about them.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `人物取自本章（${names.join('、') || name}），转折句“${clip(contrast, 120)}”用来检验“作者是否意识到另一种声音”。`,
        `Figures come from the chapter (${names.join(', ') || name}); the contrast sentence "${clip(contrast, 120)}" tests whether the author acknowledges another voice.`,
      ),
      objectives: L.objectives(ctx, [
        ['能识别文本中“被提到但未发言”的角色。', 'Identify figures who are mentioned but never given a voice.'],
        ['能基于文本线索（而非想象）为角色构造合理立场。', 'Construct a plausible stance from textual clues rather than pure invention.'],
        ['能区分“作者没写”与“这件事没发生”。', 'Distinguish "the author did not write it" from "it did not happen".'],
      ]),
      skills: silentVoices.skills,
      judgmentDesign: ctx.t(
        '判断力训练在“推断的边界”：给沉默者写台词很容易滑向编造，所以每一步都要求指出文本依据；学生要学会说“这里文本没有说，我只能推测”。',
        'Judgement is trained at the boundary of inference: writing a line for a silent figure slides easily into invention, so every step demands a textual anchor. Students learn to say "the text does not say; I am only inferring".',
      ),
      flexibilityDesign: ctx.t(
        '视角切换是核心：同一事实换一个人讲，意义就变了；最后的“作者为何沉默”把注意力从内容转向叙事选择，训练“框架可变”的意识。',
        'Perspective switching is the core: the same fact means something else in another mouth. The closing question about the author’s silence shifts attention from content to narrative choice, training awareness that framing is a choice.',
      ),
      materials: materials(ctx, [
        ctx.t('角色卡（空白，由学生填写沉默者身份）', 'Blank role cards for students to define the silent figure'),
        ctx.t('“文本依据”便签（每角色 2 张）', 'Textual-anchor sticky notes (two per role)'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('你写的这句话，文本哪一处支持它？如果找不到，我们该叫它什么？', 'Which part of the text supports the line you wrote? If there is none, what should we call it?'),
        ctx.t('这个人没有发言，是因为不重要，还是因为没被问到？', 'Is this person silent because they do not matter, or because nobody asked?'),
        ctx.t(`如果由「${name}」来叙述同一件事，哪一句会最先被删掉？`, `If ${name} narrated the same event, which sentence would disappear first?`),
        ctx.t('作者省略的，是信息，还是视角？这两者有什么区别？', 'Has the author omitted information or a viewpoint? What is the difference?'),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层给角色填空模板（I am ___. I saw ___. I want ___.）；B 层要求两句台词并各配依据；C 层要求写“作者的反驳”——作者会怎样回应这个沉默者。',
        'Differentiation: Layer A gets a frame (I am ___. I saw ___. I want ___.); Layer B writes two lines with anchors; Layer C writes the author’s rebuttal — how the author would answer this silent figure.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('角色识别', 'Identifying the silenced'),
          ctx.s('能找到角色，但说不出沉默的原因。', 'Finds a figure but cannot explain the silence.'),
          ctx.s('能区分“没被写”与“没发生”，并给出三种可能原因。', 'Distinguishes "not written" from "not happened" and offers three possible reasons.'),
        ],
        [
          ctx.s('文本依据', 'Textual grounding'),
          ctx.s('台词主要来自想象，文本依据牵强。', 'The line is mostly invented; the anchor is a stretch.'),
          ctx.s('每句台词都能指回具体段落，并标出推测部分。', 'Each line points to a specific passage, with inference clearly marked.'),
        ],
        [
          ctx.s('视角转换', 'Perspective shift'),
          ctx.s('换视角后内容基本没变。', 'The perspective changes but the content barely does.'),
          ctx.s('换视角后同一事实产生不同意义，且能指出差异来源。', 'The same fact means something different, and the source of the difference is named.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(contrast, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  6. Concept boundary                                                       */
/* -------------------------------------------------------------------------- */

const conceptBoundary: Template = {
  id: 'concept-boundary',
  kind: 'game',
  skills: ['criteria', 'flexibility', 'inference'],
  weight: 0.9,
  build: (ctx) => {
    const term = ctx.term(0)
    const term2 = ctx.term(1)
    const claim = ctx.anchor(ctx.a.claims) || ctx.a.gist
    const steps: Step[] = [
      {
        title: ctx.s('一分钟定义', 'One-minute definition'),
        detail: ctx.t(
          `每人独立写一句「${term}」的定义，不许用本章原句，不许用同义词替换。写完立起，全班快速扫读，找出三个互相矛盾的定义。`,
          `Each student writes one definition of "${term}" without reusing a chapter sentence or swapping in a synonym. Hold them up, scan the room, and find three definitions that contradict each other.`,
        ),
        weight: 1.3,
      },
      {
        title: ctx.s('边界案例', 'Boundary cases'),
        detail: ctx.t(
          `教师给三个案例：明显属于、明显不属于、说不清。小组把案例排到一条线上，并写出“判它属于”的那条标准。本章的例子：“${clip(claim, 130)}”属于哪一档？`,
          `The teacher gives three cases: clearly in, clearly out, and undecidable. Groups place them on a line and write the criterion that decides membership. Where does the chapter’s own case — "${clip(claim, 130)}" — fall?`,
        ),
        weight: 1.9,
      },
      {
        title: ctx.s('改一个词，判断变不变', 'Swap one word'),
        detail: ctx.t(
          `把定义中的关键词换成一个近义或日常说法（例如把「${term}」换成 “shop / place / 那个地方”），再看刚才的案例排序是否变化。变了，说明定义依赖那个词；没变，说明这个词不是关键。`,
          `Replace the key word in the definition with a near-synonym or everyday word (e.g. "${term}" → "shop / place / that spot") and re-sort the cases. If the order changes, the definition depends on that word; if not, the word was not doing the work.`,
        ),
        weight: 1.7,
      },
      {
        title: ctx.s('法庭式质询', 'Cross-examination'),
        detail: ctx.t(
          `两组交换定义，各找一个“按你的定义会出错”的反例。被质询方只能做三件事：承认、修补定义、或指出反例不成立。每轮 90 秒。`,
          `Two groups swap definitions and each finds one counter-example where the other’s definition fails. The defending group may only concede, repair the definition, or show the counter-example does not hold. Ninety seconds per round.`,
        ),
        weight: 1.8,
      },
      {
        title: ctx.s('一词两用', 'One word, two worlds'),
        detail: ctx.t(
          `对比「${term}」在本章的含义与日常用法（或另一个学科中的用法），写一句“在本章，它指的是___；在日常，它常指___；混用会导致___”。`,
          `Compare "${term}" as used in this chapter with its everyday meaning (or its meaning in another subject). Write: "Here it means ___; in everyday talk it usually means ___; mixing them leads to ___."`,
        ),
        weight: 1.3,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('只做 2 个案例、跳过第 5 步，改为教师总结 1 分钟，省 6 分钟。', 'Use only two cases and skip step 5, replacing it with a one-minute teacher summary to save six minutes.'),
    )
    return {
      templateId: conceptBoundary.id,
      kind: conceptBoundary.kind,
      name: ctx.t(`概念边界游戏：「${term}」到底指什么？`, `Concept Boundary Game: what exactly does "${term}" mean?`),
      oneLiner: ctx.t('用边界案例逼出定义，再换一个词看判断是否还站得住。', 'Use boundary cases to force a definition, then swap one word and see whether the judgement survives.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `核心概念「${term}」取自本章高频词，另一高频词「${term2}」用作干扰项；案例使用本章原句“${clip(claim, 120)}”，确保讨论不脱离课文。`,
        `The core concept "${term}" is the chapter’s own high-frequency term, with "${term2}" as a decoy; the case uses the chapter sentence "${clip(claim, 120)}" so the debate stays anchored in the text.`,
      ),
      objectives: L.objectives(ctx, [
        ['能写出可操作的定义，而不是同义反复。', 'Write an operational definition rather than a tautology.'],
        ['能用边界案例检验定义的松紧。', 'Use boundary cases to test whether a definition is too loose or too tight.'],
        ['能识别同一词在不同语境中的意义滑动。', 'Recognise meaning slippage when the same word moves between contexts.'],
      ]),
      skills: conceptBoundary.skills,
      judgmentDesign: ctx.t(
        '判断力训练在“标准的松紧”：定义太松则什么都能装，太紧则把典型案例排除。学生必须用案例反复校准，体验“标准决定结论”。',
        'Judgement is trained through the tightness of criteria: too loose and anything qualifies, too tight and typical cases are excluded. Students calibrate against cases and experience how the criterion decides the conclusion.',
      ),
      flexibilityDesign: ctx.t(
        '换词实验是关键设计：只改一个词，案例排序就可能翻转，学生因此看到“定义不是固定的，而是可调的”；第 5 步把这种滑动显性化。',
        'The word-swap experiment is the key design: one word changed and the ordering can flip, so students see definitions as adjustable rather than fixed. Step 5 makes that slippage explicit.',
      ),
      materials: materials(ctx, [
        ctx.t('空白定义卡（每人 1 张）', 'Blank definition cards (one per student)'),
        ctx.t('案例条 3 张 + 一条“归属线”地贴', 'Three case strips and a floor line for placement'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t(`你的定义能不能排除一个“明显不是「${term}」”的例子？试一个。`, `Can your definition exclude something that is clearly not "${term}"? Try one.`),
        ctx.t('这个案例是“不是”，还是“我说不清”？两者对定义的要求不同。', 'Is this case a "no", or an "I cannot tell"? The two demand different definitions.'),
        ctx.t('你改的是词，还是标准？为什么排序变了？', 'Did you change the word or the criterion? Why did the order move?'),
        ctx.t(`本章作者用「${term}」时，和你平时用它时，指的是同一件事吗？`, `When the author says "${term}", is it the same thing you mean in everyday life?`),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层用“是 / 不是 / 说不清”三格代替连续排序；B 层要求写出判定标准；C 层要求给出“必要且充分条件”并接受反例质询。',
        'Differentiation: Layer A uses three boxes (yes / no / cannot tell) instead of a continuum; Layer B must state the criterion; Layer C must give necessary and sufficient conditions and face counter-examples.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('定义质量', 'Definition quality'),
          ctx.s('定义是同义反复，或只是举例。', 'The definition is circular or merely an example.'),
          ctx.s('定义可操作，能排除非典型案例，也能容纳典型 case。', 'The definition is operational: it excludes non-cases and admits typical ones.'),
        ],
        [
          ctx.s('边界判断', 'Boundary judgement'),
          ctx.s('只能分“是/不是”，遇到模糊案例就回避。', 'Only sorts yes/no and avoids the fuzzy case.'),
          ctx.s('能说明模糊案例为何模糊，并给出所需信息。', 'Explains why the fuzzy case is fuzzy and what information would settle it.'),
        ],
        [
          ctx.s('意义滑动', 'Meaning slippage'),
          ctx.s('认为一个词只有一个意思。', 'Assumes one word has one meaning.'),
          ctx.s('能指出本章用法与日常用法的差异，并说明混用后果。', 'Names the gap between the chapter’s usage and everyday usage, and the cost of mixing them.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(claim, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  7. Transfer mission                                                       */
/* -------------------------------------------------------------------------- */

const transferMission: Template = {
  id: 'transfer-mission',
  kind: 'project',
  skills: ['transfer', 'alternatives', 'criteria'],
  weight: 1.1,
  build: (ctx) => {
    const tension = ctx.tension()
    const term = ctx.term(0)
    const claim = ctx.anchor(ctx.a.claims) || ctx.a.gist
    const steps: Step[] = [
      {
        title: ctx.s('提取可迁移结构', 'Extract the transferable structure'),
        detail: ctx.t(
          `把本章压缩成一个“结构句”：当 ___ 时，人们倾向 ___，结果是 ___。结构句里不能出现本章的人物名，只能出现角色（如“决策者”“使用者”）。`,
          `Compress the chapter into one structural sentence: when ___, people tend to ___, and the result is ___. No character names allowed — only roles such as "decision-maker" or "user".`,
        ),
        weight: 1.5,
      },
      {
        title: ctx.s('找本地对应案例', 'Find a local case'),
        detail: ctx.t(
          `在校园、社区或最近新闻里找一个结构相同的案例（不是主题相同，而是“关系”相同）。写三行：谁做决定 / 谁承担后果 / 谁没有发言权。`,
          `Find a case in school, the neighbourhood, or recent news with the same structure — same relationships, not same topic. Write three lines: who decides / who bears the consequences / who has no voice.`,
        ),
        weight: 1.6,
      },
      {
        title: ctx.s('用本章标准评估', 'Evaluate with the chapter’s criteria'),
        detail: ctx.t(
          `从本章提炼 3 条评估标准（如“证据是否公开”“代价由谁承担”“有没有替代方案”），用它们给本地案例打分 1–5，并写出最低分那一项的原因。参考主张：“${clip(claim, 120)}”。`,
          `Derive three criteria from the chapter (e.g. is the evidence public? who bears the cost? is there an alternative?), score the local case 1–5 on each, and explain the lowest score. Reference claim: "${clip(claim, 120)}".`,
        ),
        weight: 1.9,
      },
      {
        title: ctx.s('设计三步行动', 'Design a three-step action'),
        detail: ctx.t(
          `设计一个 3 步行动（每步不超过一周），要求包含：一个信息动作（去问/去查）、一个说服动作（找谁谈）、一个退让动作（如果对方不同意）。`,
          `Design a three-step action (each step under a week) containing an information move (ask/check), a persuasion move (talk to whom), and a fallback move (if they say no).`,
        ),
        weight: 1.7,
      },
      {
        title: ctx.s('压力测试：如果条件变了', 'Stress test: if conditions change'),
        detail: ctx.t(
          `给对方的方案加两个限制：预算减半、时间缩短一半。小组必须在 5 分钟内改出 B 版，并说明“哪一步最先被删，为什么”。`,
          `Add two constraints to another group’s plan: half the budget, half the time. They must produce a B-version in five minutes and say which step gets cut first, and why.`,
        ),
        weight: 1.6,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('去掉第 5 步，行动方案改为 2 步，省 9 分钟。', 'Drop step 5 and reduce the action plan to two steps to save nine minutes.'),
    )
    return {
      templateId: transferMission.id,
      kind: transferMission.kind,
      name: ctx.t(`迁移任务：把「${tension}」带回我们的校园`, `Transfer Mission: bringing "${tension}" back to our school`),
      oneLiner: ctx.t('把课文的关系结构抽出来，套到一个真实本地案例上，再做预算减半的压力测试。', 'Lift the relational structure out of the text, apply it to a real local case, then stress-test it with a halved budget.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `迁移的不是主题，而是本章的关系结构（围绕「${term}」的决策—后果—沉默者链条）；评估标准直接来自本章主张“${clip(claim, 110)}”。`,
        `What transfers is not the topic but the chapter’s relational structure (the decision–consequence–silenced chain around "${term}"); the criteria come straight from the claim "${clip(claim, 110)}".`,
      ),
      objectives: L.objectives(ctx, [
        ['能把具体故事抽象成可迁移的关系结构。', 'Abstract a concrete story into a transferable relational structure.'],
        ['能用文本提炼的标准评价一个真实案例。', 'Evaluate a real case with criteria derived from the text.'],
        ['能在资源受限时修改方案并说明取舍。', 'Revise a plan under resource constraints and justify the trade-off.'],
      ]),
      skills: transferMission.skills,
      judgmentDesign: ctx.t(
        '判断力训练在“标准迁移是否合法”：学生必须说明本地案例与本章在哪些维度可比、哪些不可比，避免“看起来像”就下结论。',
        'Judgement is trained in the legitimacy of transfer: students must state which dimensions are comparable and which are not, instead of concluding from surface resemblance.',
      ),
      flexibilityDesign: ctx.t(
        '预算减半的压力测试强制方案变形：同一目标在两种资源条件下产生两套路径，学生体验“目标不变、手段可变”。',
        'The halved-budget stress test forces the plan to morph: one goal, two resource conditions, two routes — training "same goal, different means".',
      ),
      materials: materials(ctx, [
        ctx.t('迁移结构图（结构句 + 三行角色表）', 'Transfer map (structural sentence + three role lines)'),
        ctx.t('标准评分表（3 条标准 × 1–5 分）', 'Criteria sheet (three criteria × 1–5)'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('你的本地案例和本章，像在哪里？请说出“关系”而不是“话题”。', 'Where exactly does your local case resemble the chapter? Name the relationship, not the topic.'),
        ctx.t('这条标准是本章提出的，还是你加进去的？', 'Was this criterion proposed by the chapter, or added by you?'),
        ctx.t('如果预算减半，你先砍哪一步？砍掉它，目标还成立吗？', 'With half the budget, which step goes first? Does the goal survive without it?'),
        ctx.t('谁在这个方案里没有发言权？你打算怎么处理？', 'Who has no voice in your plan, and what will you do about it?'),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层用“结构句填空 + 两步行动”；B 层补齐三条标准；C 层要写“不可迁移之处”以及判断可比性的依据。',
        'Differentiation: Layer A uses a structural cloze plus a two-step action; Layer B completes the three criteria; Layer C writes what does not transfer and the grounds for judging comparability.',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('结构抽象', 'Structural abstraction'),
          ctx.s('结构句仍停留在本章具体情节。', 'The structural sentence is still stuck on the chapter’s specific plot.'),
          ctx.s('结构句只含角色与关系，能套用到新案例。', 'The structural sentence contains only roles and relations and fits a new case.'),
        ],
        [
          ctx.s('标准迁移', 'Criteria transfer'),
          ctx.s('标准与本章无关，或只是常识口号。', 'Criteria are unrelated to the chapter or are slogans.'),
          ctx.s('标准可追溯到本章，且能解释评分差异。', 'Criteria trace back to the chapter and explain the scoring differences.'),
        ],
        [
          ctx.s('受限修改', 'Revision under constraints'),
          ctx.s('减预算后只是“少做一点”，目标悄悄缩水。', 'The halved budget just means "do less"; the goal quietly shrinks.'),
          ctx.s('能指出被牺牲的环节，并说明目标是否仍然成立。', 'Names the sacrificed element and judges whether the goal still holds.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(claim, 220),
    }
  },
}

/* -------------------------------------------------------------------------- */
/*  8. Framing workshop                                                       */
/* -------------------------------------------------------------------------- */

const framingWorkshop: Template = {
  id: 'framing-workshop',
  kind: 'writing',
  skills: ['framing', 'perspective', 'criteria'],
  weight: 0.9,
  build: (ctx) => {
    const quote = ctx.anchor(ctx.a.quotes) || ctx.a.gist
    const numbers = ctx.a.numbers.slice(0, 3)
    const term = ctx.term(0)
    const steps: Step[] = [
      {
        title: ctx.s('事实清单', 'Fact list'),
        detail: ctx.t(
          `只写“可以被核查的事实”，不写形容词。至少 4 条，其中 1 条必须包含数字（本章出现的数字：${numbers.join('、') || '无，可用文中可核查的陈述'}）。`,
          `List only checkable facts — no adjectives. At least four, one of which contains a number (numbers in this chapter: ${numbers.join(', ') || 'none; use a checkable statement instead'}).`,
        ),
        weight: 1.4,
      },
      {
        title: ctx.s('三种标题', 'Three headlines'),
        detail: ctx.t(
          `给同一组事实写三个标题：中立版 / 煽动版 / 同情版。每个标题只能改 2–3 个词，其余事实不变。`,
          `Write three headlines for the same facts: neutral / provocative / sympathetic. Each may change only two or three words; the facts stay the same.`,
        ),
        weight: 1.7,
      },
      {
        title: ctx.s('找出“那个词”', 'Find the loaded word'),
        detail: ctx.t(
          `交换标题，圈出“让态度发生变化的那一个词”，并把它替换成中性词，看语气是否回落。参考本章原句：“${clip(quote, 140)}”。`,
          `Swap headlines, circle the one word that shifts the attitude, then replace it with a neutral word and see whether the tone settles. Reference sentence: "${clip(quote, 140)}".`,
        ),
        weight: 1.8,
      },
      {
        title: ctx.s('同一段，两种导语', 'One paragraph, two leads'),
        detail: ctx.t(
          `为本章同一段写两条导语（各 40 词）：一条让读者先同情「${term}」的受益者，一条让读者先同情承担代价的人。两条都必须使用原文事实。`,
          `Write two 40-word leads for the same paragraph: one that makes readers sympathise first with the beneficiaries of "${term}", one with those who bear the cost. Both must use facts from the text.`,
        ),
        weight: 1.9,
      },
      {
        title: ctx.s('元反思', 'Meta-reflection'),
        detail: ctx.t(
          `回答三个问题：哪个标题最像我会点开的？为什么？如果我只读标题，我会误以为什么？我平时最容易接受哪种框架？`,
          `Answer three questions: which headline would I actually click, and why? If I read only the headline, what would I wrongly conclude? Which framing do I usually accept most readily?`,
        ),
        weight: 1.3,
      },
    ]
    const plans = timePlans(
      ctx,
      steps,
      ctx.duration,
      ctx.t('只写两个标题（中立 / 煽动），导语改为口头一句，省 7 分钟。', 'Write only two headlines (neutral / provocative) and make the lead a single spoken sentence to save seven minutes.'),
    )
    return {
      templateId: framingWorkshop.id,
      kind: framingWorkshop.kind,
      name: ctx.t(`标题工坊：同一件事，三种说法`, 'Headline Workshop: one event, three tellings'),
      oneLiner: ctx.t('用三个标题改变同一组事实的框架，再找出那个真正起作用的词。', 'Use three headlines to reframe the same facts, then isolate the one word that does the work.'),
      duration: ctx.duration,
      chapterLink: ctx.t(
        `事实与数字全部来自本章（关键词「${term}」；数字 ${numbers.join('、') || '见原文'}），改写只允许动词，不允许动事实。`,
        `Facts and numbers come from the chapter (key term "${term}"; figures ${numbers.join(', ') || 'in the text'}); students may change words, never facts.`,
      ),
      objectives: L.objectives(ctx, [
        ['能区分事实陈述与评价性措辞。', 'Separate factual statements from evaluative wording.'],
        ['能通过换词改变同一事实的框架，并指出机制。', 'Reframe the same fact by swapping words and name the mechanism.'],
        ['能反思自己更易接受哪种框架。', 'Reflect on which framing they personally accept most easily.'],
      ]),
      skills: framingWorkshop.skills,
      judgmentDesign: ctx.t(
        '判断力训练在“措辞如何影响判断”：学生必须把事实与形容词分离，看到同一事实在三种框架下导向三种结论，从而对“读到的第一版”保持警惕。',
        'Judgement is trained in how wording steers it: students separate facts from adjectives and watch one fact lead to three conclusions under three frames, building suspicion of the first version they read.',
      ),
      flexibilityDesign: ctx.t(
        '同一段写两条相反导语，是最直接的灵活性训练：事实不变，读者立场被重新安置；元反思把这种能力转向自身。',
        'Writing two opposite leads for one paragraph is direct flexibility training: facts fixed, reader allegiance relocated. The meta-reflection turns the skill on the student’s own habits.',
      ),
      materials: materials(ctx, [
        ctx.t('事实清单表（4 行，禁止形容词）', 'Fact-list sheet (four rows, adjectives banned)'),
        ctx.t('标题卡 3 张（不同颜色）', 'Three headline cards in different colours'),
      ]),
      steps,
      teacherPrompts: [
        ctx.t('这个词是事实，还是评价？删掉它，事实还剩下什么？', 'Is this word a fact or an evaluation? Delete it — what is left of the fact?'),
        ctx.t('三个标题都“真实”，为什么读起来像三件事？', 'All three headlines are "true" — why do they read like three different events?'),
        ctx.t('如果只读标题的人来做决定，会做错什么？', 'If someone decided using only the headline, what would they get wrong?'),
        ctx.t('你自己最容易相信哪一种说法？这和你的立场有关吗？', 'Which version do you believe most easily, and does that relate to where you stand?'),
      ],
      grouping: grouping(ctx),
      differentiation: `${levelHint(ctx)}\n${ctx.t(
        '差异化：A 层给“事实 / 形容词”两栏分类表；B 层要求解释换词后的读者反应；C 层要求分析标题背后的媒体逻辑（点击、立场、受众）。',
        'Differentiation: Layer A uses a fact/adjective sorting table; Layer B explains the reader response after the word swap; Layer C analyses the media logic behind the headline (clicks, stance, audience).',
      )}`,
      rubric: rubric(ctx, [
        [
          ctx.s('事实与措辞', 'Fact vs wording'),
          ctx.s('事实清单里混入形容词和判断。', 'Adjectives and judgements leak into the fact list.'),
          ctx.s('事实清单可核查，且能逐条指出被删掉的评价词。', 'The fact list is checkable, and each removed evaluative word is named.'),
        ],
        [
          ctx.s('框架转换', 'Reframing'),
          ctx.s('三个标题只是换了语气，框架没变。', 'The three headlines change tone but not frame.'),
          ctx.s('三个标题导向三种不同结论，且能指出关键用词。', 'The three headlines lead to three different conclusions, with the pivotal word identified.'),
        ],
        [
          ctx.s('自我反思', 'Self-reflection'),
          ctx.s('反思停留在“媒体都有偏见”。', 'Reflection stops at "the media is biased".'),
          ctx.s('能说出自己偏向哪种框架，并给出一个具体例子。', 'Names their own preferred framing with a concrete example.'),
        ],
      ]),
      compress: plans.compress,
      extend: plans.extend,
      anchorQuote: clip(quote, 220),
    }
  },
}

export const TEMPLATES: Template[] = [
  evidenceCourt,
  stanceSwitch,
  variableLab,
  cutJustify,
  silentVoices,
  conceptBoundary,
  transferMission,
  framingWorkshop,
]

export const TEMPLATE_BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]))

export { clip }
