import { describe, expect, it } from 'vitest'
import { analyzeChapter, countWords, extractKeyTerms, splitSentences } from '../lib/analyzer'
import { SAMPLE_TEXT } from '../lib/sample'

describe('text preparation', () => {
  it('splits sentences without breaking abbreviations or decimals', () => {
    const sentences = splitSentences(
      'Dr. Patel arrived at 9.30 a.m. She said the report was late. Nobody disagreed!',
    )
    expect(sentences).toHaveLength(3)
    expect(sentences[0]).toContain('Dr. Patel')
    expect(sentences[2]).toContain('disagreed')
  })

  it('counts words and ignores stopwords in key terms', () => {
    const text = 'The market report about the market was late. The market opened again.'
    expect(countWords(text)).toBeGreaterThan(10)
    const terms = extractKeyTerms(text, 5)
    expect(terms).toContain('market')
    expect(terms).not.toContain('the')
  })

  it('finds Chinese key terms with the CJK path', () => {
    const terms = extractKeyTerms('城市发展需要保护老市场。市场不仅是买卖的地方，也是社区的客厅。', 5)
    expect(terms.join('')).toContain('市场')
  })
})

describe('chapter analysis on the sample', () => {
  const analysis = analyzeChapter(SAMPLE_TEXT)

  it('reads a full chapter', () => {
    expect(analysis.wordCount).toBeGreaterThan(450)
    expect(analysis.sentences.length).toBeGreaterThan(20)
    expect(analysis.paragraphs.length).toBeGreaterThanOrEqual(6)
  })

  it('extracts content-bearing key terms and proper nouns', () => {
    expect(analysis.keyTerms.map((t) => t.toLowerCase())).toContain('market')
    expect(analysis.properNouns.join(' ')).toMatch(/Patel|Priya|Bramford/)
  })

  it('mines claims, evidence, contrasts and quotes from this specific text', () => {
    expect(analysis.claims.length).toBeGreaterThan(2)
    expect(analysis.evidence.join(' ')).toMatch(/%|percent|report|survey/i)
    expect(analysis.contrasts.join(' ')).toMatch(/however|but|although|less often/i)
    expect(analysis.quotes.length).toBeGreaterThan(0)
    expect(analysis.numbers.length).toBeGreaterThan(2)
  })

  it('detects the dominant theme and its tension', () => {
    expect(['community', 'economy']).toContain(analysis.themes[0].id)
    expect(analysis.tension?.zh.length).toBe(2)
    expect(analysis.gist.length).toBeGreaterThan(30)
  })

  it('does not pretend to analyse empty input', () => {
    const empty = analyzeChapter('   ')
    expect(empty.wordCount).toBe(0)
    expect(empty.keyTerms).toHaveLength(0)
  })
})
