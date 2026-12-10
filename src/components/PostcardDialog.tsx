import { useEffect, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '#/components/ui/dialog'
import { placeOf } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import { drawPostcard } from '#/lib/postcard'
import type { MediaItem } from '#/lib/types'

interface PostcardDialogProps {
  /** The station to make a card for; null keeps the dialog closed. */
  item: MediaItem | null
  /** Captures the globe as it looks now. */
  snapshot: () => Promise<string | null>
  onClose: () => void
}

/** A shareable picture of the station you are listening to and where it is. */
export function PostcardDialog({ item, snapshot, onClose }: PostcardDialogProps) {
  const { t, lang } = useI18n()
  const [card, setCard] = useState<{ url: string; file: File } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!item) return
    let current = true
    let url: string | null = null
    setCard(null)
    setFailed(false)
    void (async () => {
      try {
        const place = placeOf(item, lang)
        const where = item.nowhere
          ? ''
          : `${Math.abs(item.lat).toFixed(2)}°${item.lat >= 0 ? 'N' : 'S'} ${Math.abs(item.lng).toFixed(2)}°${item.lng >= 0 ? 'E' : 'W'} · `
        const blob = await drawPostcard(await snapshot(), item, {
          caption: t('Listening on Babwave'),
          place,
          footnote: `${where}${new Date().toLocaleDateString(lang, { dateStyle: 'long' })}`,
        })
        if (!current) return
        const safeName = item.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'babwave'
        url = URL.createObjectURL(blob)
        setCard({ url, file: new File([blob], `${safeName}.png`, { type: 'image/png' }) })
      } catch {
        if (current) setFailed(true)
      }
    })()
    return () => {
      current = false
      if (url) URL.revokeObjectURL(url)
    }
    // Redraw only when a different station is chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id])

  const canShare =
    card && typeof navigator.canShare === 'function' && navigator.canShare({ files: [card.file] })

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Postcard')}</DialogTitle>
          <DialogDescription>
            {t('A picture of where you are listening, ready to send to someone.')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid aspect-[4/5] place-items-center overflow-hidden rounded-xl bg-black/40">
          {card ? (
            <img src={card.url} alt={t('Postcard of {name}', { name: item?.name ?? '' })} className="size-full object-cover" />
          ) : (
            <p className="readout px-6 text-center">
              {failed ? t('The card could not be drawn. Try again.') : t('Drawing your card…')}
            </p>
          )}
        </div>

        {card && (
          <div className="flex gap-2">
            <Button asChild className="flex-1">
              <a href={card.url} download={card.file.name}>
                <Download className="size-4" /> {t('Download')}
              </a>
            </Button>
            {canShare && (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => void navigator.share({ files: [card.file] }).catch(() => {})}
              >
                <Share2 className="size-4" /> {t('Share')}
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
