import { useState } from 'react'
import { AlarmClock, Moon, Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover'
import { useI18n } from '#/lib/i18n'
import { usePlayer } from '#/lib/player'
import { useAlarms } from '#/lib/stores'
import { cn } from '#/lib/utils'

const SLEEP_CHOICES = [15, 30, 60, 90]

/** Sleep timer and radio alarms, behind one button in the player. */
export function TimersPopover({ now }: { now: number }) {
  const { t } = useI18n()
  const { item, sleepAt, setSleepMinutes } = usePlayer()
  const { alarms, add, update, remove } = useAlarms()
  const [time, setTime] = useState('07:00')

  const sleepLeft = sleepAt ? Math.max(1, Math.ceil((sleepAt - now) / 60_000)) : null
  const armed = alarms.some((alarm) => alarm.enabled)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'icon-btn',
            (sleepLeft || armed) && 'text-(--tuner)',
            sleepLeft && 'has-label',
          )}
          aria-label={
            sleepLeft
              ? t('Timers. Sleep timer stops playback in {n} minutes.', { n: sleepLeft })
              : t('Sleep timer and alarm')
          }
        >
          <Moon className="size-4" />
          {sleepLeft && <span className="font-mono text-xs">{sleepLeft}m</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-80 space-y-4">
        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Moon className="size-4" /> {t('Sleep timer')}
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SLEEP_CHOICES.map((minutes) => (
              <button key={minutes} type="button" className="mood" onClick={() => setSleepMinutes(minutes)}>
                {t('{n} min', { n: minutes })}
              </button>
            ))}
            <button
              type="button"
              className={cn('mood', !sleepLeft && 'opacity-50')}
              disabled={!sleepLeft}
              onClick={() => setSleepMinutes(null)}
            >
              {t('Off')}
            </button>
          </div>
          {sleepLeft && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t('Playback stops in {n} minutes.', { n: sleepLeft })}
            </p>
          )}
        </section>

        <section className="border-t border-white/10 pt-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <AlarmClock className="size-4" /> {t('Radio alarm')}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('Wakes you with a station. It can only ring while this tab stays open.')}
          </p>

          {alarms.length > 0 && (
            <ul className="mt-2 space-y-1">
              {alarms.map((alarm) => (
                <li key={alarm.id} className="flex items-center gap-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={alarm.enabled}
                      onChange={(event) => update(alarm.id, { enabled: event.target.checked })}
                      className="size-4 accent-(--tuner)"
                    />
                    <span className="font-mono">{alarm.time}</span>
                    <span className="truncate text-muted-foreground">{alarm.item.name}</span>
                  </label>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => remove(alarm.id)}
                    aria-label={t('Delete the {time} alarm', { time: alarm.time })}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (item) add(time, item)
            }}
          >
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              aria-label={t('Alarm time')}
              required
              className="h-9 rounded-md border border-white/10 bg-white/5 px-2 font-mono text-sm"
            />
            <Button type="submit" size="sm" className="h-9 min-w-0 flex-1" disabled={!item}>
              <span className="truncate">
                {item ? t('Wake me with {name}', { name: item.name }) : t('Play a station first')}
              </span>
            </Button>
          </form>
        </section>
      </PopoverContent>
    </Popover>
  )
}
