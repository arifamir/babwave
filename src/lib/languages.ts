import type { MediaItem } from './types'

/**
 * Broadcast languages we offer as filters: the catalogue's English name for
 * each, and its ISO 639 code so the browser can name it in the visitor's
 * language. Stations type their language freely, so anything not listed here
 * (misspellings, dialect notes, place names) is simply not offered.
 */
const CODES: Record<string, string> = {
  english: 'en', spanish: 'es', german: 'de', french: 'fr', chinese: 'zh', portuguese: 'pt',
  italian: 'it', russian: 'ru', greek: 'el', dutch: 'nl', romanian: 'ro', polish: 'pl',
  arabic: 'ar', turkish: 'tr', indonesian: 'id', serbian: 'sr', hindi: 'hi', hungarian: 'hu',
  croatian: 'hr', czech: 'cs', swahili: 'sw', ukrainian: 'uk', bulgarian: 'bg', catalan: 'ca',
  tamil: 'ta', swedish: 'sv', danish: 'da', nepali: 'ne', norwegian: 'no', bosnian: 'bs',
  japanese: 'ja', thai: 'th', tagalog: 'tl', slovak: 'sk', hebrew: 'he', korean: 'ko',
  albanian: 'sq', latvian: 'lv', finnish: 'fi', slovenian: 'sl', malayalam: 'ml', estonian: 'et',
  guarani: 'gn', afrikaans: 'af', urdu: 'ur', malay: 'ms', akan: 'ak', punjabi: 'pa',
  basque: 'eu', lithuanian: 'lt', irish: 'ga', chichewa: 'ny', azerbaijani: 'az', galician: 'gl',
  kazakh: 'kk', luganda: 'lg', kurdish: 'ku', persian: 'fa', sinhala: 'si', icelandic: 'is',
  mongolian: 'mn', zulu: 'zu', macedonian: 'mk', kannada: 'kn', luxembourgish: 'lb',
  georgian: 'ka', telugu: 'te', amharic: 'am', bengali: 'bn', armenian: 'hy', vietnamese: 'vi',
  maltese: 'mt', pashto: 'ps', belarusian: 'be', welsh: 'cy', marathi: 'mr', gujarati: 'gu',
}

/** Fewer stations than this is not worth a button. */
const MIN_STATIONS = 20

export interface LanguageCount {
  /** The catalogue's name, e.g. "french". */
  name: string
  count: number
}

/** Languages stations say they broadcast in, most stations first. */
export function languageCounts(items: MediaItem[]): LanguageCount[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    for (const name of item.langs ?? []) {
      if (name in CODES) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  return [...counts]
    .filter(([, count]) => count >= MIN_STATIONS)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }))
}

/** "french" shown to a Spanish speaker is "Francés". */
export function languageLabel(name: string, uiLang: string): string {
  let label = name
  try {
    label = new Intl.DisplayNames([uiLang], { type: 'language' }).of(CODES[name]) ?? name
  } catch {
    // Unknown code or an old browser: the English name will do.
  }
  return label.charAt(0).toLocaleUpperCase(uiLang) + label.slice(1)
}
