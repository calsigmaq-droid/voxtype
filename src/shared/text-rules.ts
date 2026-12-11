import type { DictionaryEntry } from './types'

export interface RulePolishOptions {
  removeFillers: boolean
  normalizeSpacing: boolean
  dictionary: DictionaryEntry[]
}

const ZH_FILLER_REGEX =
  /(?:^|(?<=[，。！？、；：\s]))(?:嗯+|啊+|呃+|额+|那个+|就是说|然后呢|怎么说呢|这个嘛)(?:[，、\s]+|$)/g

const EN_FILLER_REGEX = /\b(?:um+|uh+|er+|ah+|you know)\b[,\s]*/gi

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function applyRuleBasedPolish(rawText: string, options: RulePolishOptions): string {
  let text = rawText.trim()
  if (!text) return ''

  if (options.removeFillers) {
    text = text.replace(ZH_FILLER_REGEX, '')
    text = text.replace(EN_FILLER_REGEX, '')
    // Collapse immediate Chinese duplicate stuttering characters like "我我我想" -> "我想"
    text = text.replace(/([\u4e00-\u9fa5])\1{2,}/g, '$1')
  }

  for (const entry of options.dictionary) {
    if (!entry.spoken.trim()) continue
    const flags = entry.caseSensitive ? 'g' : 'gi'
    const pattern = new RegExp(escapeRegExp(entry.spoken.trim()), flags)
    text = text.replace(pattern, entry.written)
  }

  if (options.normalizeSpacing) {
    // Collapse excessive whitespace
    text = text.replace(/[ \t]{2,}/g, ' ')
    // Add a space between CJK characters and ASCII alphanumerics
    text = text.replace(/([\u4e00-\u9fa5])([A-Za-z0-9])/g, '$1 $2')
    text = text.replace(/([A-Za-z0-9])([\u4e00-\u9fa5])/g, '$1 $2')
    // Clean duplicate punctuation
    text = text.replace(/([，。！？；：]){2,}/g, '$1')
    text = text.replace(/^[，、；：]+/, '')
  }

  return text.trim()
}
