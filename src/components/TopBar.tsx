import { Link } from '@tanstack/react-router'
import {
  Car,
  Check,
  CloudRain,
  Eye,
  Languages,
  List,
  MapPinned,
  Menu,
  MoonStar,
  Radio,
  Route as RouteIcon,
  Shuffle,
  SunMoon,
  Sunrise,
  Tv,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { LANGUAGES, useI18n } from '#/lib/i18n'
import type { Lang } from '#/lib/i18n'
import type { MediaKind } from '#/lib/types'
import { cn } from '#/lib/utils'

interface TopBarProps {
  mode: MediaKind
  onMode: (mode: MediaKind) => void
  onSurprise: () => void
  canSurprise: boolean
  rain: boolean
  onRain: () => void
  onAmbient: () => void
  onCar: () => void
  night: boolean
  onNight: () => void
  onSunrise: () => void
  onJourney: () => void
  onGuess: () => void
  sheetOpen: boolean
  onSheet: () => void
  hiddenCount: number
  onRestoreHidden: () => void
}

export function TopBar(props: TopBarProps) {
  const { t, lang, setLang } = useI18n()
  const { mode } = props

  return (
    <header className="pointer-events-none absolute top-[calc(0.75rem+var(--safe-top))] right-[calc(0.75rem+var(--safe-right))] left-[calc(0.75rem+var(--safe-left))] z-10 flex items-center gap-2 md:top-[calc(1rem+var(--safe-top))] md:right-[calc(1rem+var(--safe-right))] md:left-[calc(1rem+var(--safe-left))]">
      <h1 className="wordmark pointer-events-auto">
        bab<span>wave</span>
      </h1>

      <div className="mode-switch pointer-events-auto" role="group" aria-label={t('What to tune into')}>
        <button
          type="button"
          aria-pressed={mode === 'radio'}
          className={cn(mode === 'radio' && 'is-selected')}
          onClick={() => props.onMode('radio')}
        >
          <Radio className="hidden size-4 sm:block" /> {t('Radio')}
        </button>
        <button
          type="button"
          aria-pressed={mode === 'tv'}
          className={cn(mode === 'tv' && 'is-selected')}
          onClick={() => props.onMode('tv')}
        >
          <Tv className="hidden size-4 sm:block" /> {t('TV')}
        </button>
      </div>

      <button
        type="button"
        className="chip pointer-events-auto hidden sm:inline-flex"
        onClick={props.onSurprise}
        disabled={!props.canSurprise}
        aria-label={t('Surprise me')}
      >
        <Shuffle className="size-4" />
        <span className="hidden xl:inline">{t('Surprise me')}</span>
      </button>

      <div className="pointer-events-auto ml-auto flex items-center gap-2">
        {/* The three view switches sit in the bar on wide screens and in the menu on narrow ones. */}
        <button
          type="button"
          className={cn('chip hidden lg:inline-flex', props.rain && 'is-on')}
          onClick={props.onRain}
          aria-pressed={props.rain}
        >
          <CloudRain className="size-4" /> {t('Rain')}
        </button>
        <button type="button" className="chip hidden lg:inline-flex" onClick={props.onAmbient}>
          <MoonStar className="size-4" /> {t('Ambient')}
        </button>
        <button type="button" className="chip hidden lg:inline-flex" onClick={props.onCar}>
          <Car className="size-4" /> {t('Car')}
        </button>

        <button
          type="button"
          className="chip md:hidden"
          onClick={props.onSheet}
          aria-expanded={props.sheetOpen}
          aria-label={props.sheetOpen ? t('Hide the list') : t('Browse the list')}
        >
          <List className="size-4" />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="chip" aria-label={t('Menu')}>
              <Menu className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem className="sm:hidden" onSelect={props.onSurprise} disabled={!props.canSurprise}>
              <Shuffle className="size-4" /> {t('Surprise me')}
            </DropdownMenuItem>
            <div className="lg:hidden">
              <DropdownMenuItem onSelect={props.onRain}>
                <CloudRain className="size-4" /> {t('Rain')}
                {props.rain && <Check className="ml-auto size-4" />}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={props.onAmbient}>
                <MoonStar className="size-4" /> {t('Ambient')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={props.onCar}>
                <Car className="size-4" /> {t('Car')}
              </DropdownMenuItem>
            </div>
            <DropdownMenuItem onSelect={props.onNight}>
              <SunMoon className="size-4" /> {t('Day and night')}
              {props.night && <Check className="ml-auto size-4" />}
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="readout">{t('Things to try')}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={props.onSunrise} disabled={!props.canSurprise}>
              <Sunrise className="size-4" /> {t('Sunrise radio')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onJourney} disabled={!props.canSurprise}>
              <RouteIcon className="size-4" /> {t('Radio journey')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onGuess} disabled={!props.canSurprise}>
              <MapPinned className="size-4" /> {t('Guess where')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Languages className="size-4" /> {t('Language')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={lang} onValueChange={(value) => setLang(value as Lang)}>
                  {LANGUAGES.map((language) => (
                    <DropdownMenuRadioItem key={language.code} value={language.code}>
                      {language.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            {props.hiddenCount > 0 && (
              <DropdownMenuItem onSelect={props.onRestoreHidden}>
                <Eye className="size-4" /> {t('Show hidden stations again ({n})', { n: props.hiddenCount })}
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="readout">Babwave</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link to="/about">{t('About & sources')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/faq">{t('Questions')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/privacy">{t('Privacy')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/terms">{t('Terms')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/contact">{t('Contact')}</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
