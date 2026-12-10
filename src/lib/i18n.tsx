import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

/**
 * Translations. English text is the key: `t('Saved')` returns the Spanish
 * string when Spanish is active, and 'Saved' itself otherwise. Placeholders
 * use braces: `t('{n} stations', { n: 12 })`.
 *
 * To add a language: copy src/locales/es.ts, translate the values, and add
 * one line to LANGUAGES and to LOADERS below.
 */

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt', name: 'Português' },
] as const

export type Lang = (typeof LANGUAGES)[number]['code']
type Dictionary = Record<string, string>

const LOADERS: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Dictionary }>> = {
  es: () => import('#/locales/es'),
  fr: () => import('#/locales/fr'),
  de: () => import('#/locales/de'),
  pt: () => import('#/locales/pt'),
}

const STORAGE_KEY = 'babwave:lang'
const isLang = (value: unknown): value is Lang => LANGUAGES.some((l) => l.code === value)

export type Translate = (text: string, vars?: Record<string, string | number>) => string

interface I18n {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Translate
}

const fill = (text: string, vars?: Record<string, string | number>) =>
  vars ? text.replace(/\{(\w+)\}/g, (whole, key: string) => String(vars[key] ?? whole)) : text

const I18nContext = createContext<I18n>({ lang: 'en', setLang: () => {}, t: fill })

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // The server always renders English; the visitor's language is applied
  // after hydration so the two renders match.
  const [lang, setLangState] = useState<Lang>('en')
  const [dictionary, setDictionary] = useState<Dictionary>({})

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    const preferred = navigator.language.slice(0, 2)
    if (isLang(stored)) setLangState(stored)
    else if (isLang(preferred)) setLangState(preferred)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    if (lang === 'en') {
      setDictionary({})
      return
    }
    let current = true
    void LOADERS[lang]().then((module) => {
      if (current) setDictionary(module.default)
    })
    return () => {
      current = false
    }
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Not persisted; fine.
    }
  }, [])

  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (text, vars) => fill(dictionary[text] ?? text, vars) }),
    [lang, setLang, dictionary],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)
