import type { MediaItem } from './types'

const WIDTH = 1080
const HEIGHT = 1350
const INK = '#06080d'
const TUNER = '#ffb347'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

/** Breaks text into at most `maxLines` lines that fit `maxWidth`, ending with an ellipsis if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate
      continue
    }
    lines.push(line)
    line = word
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  else if (line && lines.length === maxLines) {
    let last = lines[maxLines - 1]
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[maxLines - 1] = `${last}…`
  }
  return lines
}

export interface PostcardText {
  /** Small caption above the station name, e.g. "Listening on Babwave". */
  caption: string
  place: string
  /** Bottom line, e.g. coordinates and the date. */
  footnote: string
}

/**
 * Draws a shareable portrait image: the globe as it looks right now, with the
 * station's name and place set over it.
 */
export async function drawPostcard(
  globe: string | null,
  item: MediaItem,
  text: PostcardText,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable')

  ctx.fillStyle = INK
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  if (globe) {
    // Cover the card with the globe view, keeping its centre (the station).
    const image = await loadImage(globe)
    const scale = Math.max(WIDTH / image.width, HEIGHT / image.height)
    const w = image.width * scale
    const h = image.height * scale
    ctx.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2 - 120, w, h)
  }

  // Darken towards the bottom so the type stays readable on any imagery.
  const shade = ctx.createLinearGradient(0, HEIGHT * 0.35, 0, HEIGHT)
  shade.addColorStop(0, 'rgba(6, 8, 13, 0)')
  shade.addColorStop(0.55, 'rgba(6, 8, 13, 0.82)')
  shade.addColorStop(1, 'rgba(6, 8, 13, 0.97)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const margin = 80
  ctx.textBaseline = 'alphabetic'

  ctx.font = '800 44px "Bricolage Grotesque", sans-serif'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('bab', margin, 120)
  ctx.fillStyle = TUNER
  ctx.fillText('wave', margin + ctx.measureText('bab').width, 120)

  await document.fonts.load('800 92px "Bricolage Grotesque"').catch(() => {})
  ctx.font = '800 92px "Bricolage Grotesque", sans-serif'
  const nameLines = wrap(ctx, item.name, WIDTH - margin * 2, 3)
  let y = HEIGHT - 250 - (nameLines.length - 1) * 100

  ctx.font = '500 26px "JetBrains Mono", monospace'
  ctx.fillStyle = TUNER
  ctx.fillText(text.caption.toUpperCase(), margin, y - 110)

  ctx.font = '800 92px "Bricolage Grotesque", sans-serif'
  ctx.fillStyle = '#ffffff'
  for (const line of nameLines) {
    ctx.fillText(line, margin, y)
    y += 100
  }

  ctx.font = '500 40px "Instrument Sans", sans-serif'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)'
  ctx.fillText(wrap(ctx, text.place, WIDTH - margin * 2, 1)[0] ?? '', margin, y - 20)

  ctx.font = '400 26px "JetBrains Mono", monospace'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.fillText(text.footnote, margin, HEIGHT - 80)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the card'))), 'image/png'),
  )
}
