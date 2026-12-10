import { createFileRoute } from '@tanstack/react-router'
import { PageShell } from '#/components/PageShell'
import { REPO_URL } from '#/lib/site'

export const Route = createFileRoute('/about')({
  head: () => ({ meta: [{ title: 'About & sources — Babwave' }] }),
  component: About,
})

const SOURCES = [
  {
    name: 'Radio Browser',
    href: 'https://www.radio-browser.info',
    what: 'The radio stations: names, locations and stream addresses, kept up to date by listeners.',
  },
  {
    name: 'iptv-org',
    href: 'https://github.com/iptv-org/iptv',
    what: 'The TV channels: a community list of streams that broadcasters publish openly.',
  },
  {
    name: 'Esri World Imagery',
    href: 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9',
    what: 'The satellite picture of the Earth and its place labels.',
  },
  {
    name: 'Natural Earth',
    href: 'https://www.naturalearthdata.com',
    what: 'Country borders, used to place stations that list a country but no coordinates.',
  },
  {
    name: 'Open-Meteo',
    href: 'https://open-meteo.com',
    what: 'The temperature and sky shown under the station you are tuned to.',
  },
  {
    name: 'RainViewer',
    href: 'https://www.rainviewer.com',
    what: 'The rain radar layer.',
  },
  {
    name: 'MapLibre GL JS',
    href: 'https://maplibre.org',
    what: 'The open-source engine that draws the globe.',
  },
]

function About() {
  return (
    <PageShell
      title="Every light is someone broadcasting."
      intro="Babwave puts live radio and television on a globe. Turn it, stop anywhere, and you are listening to what is on air in that place right now."
    >
      <h2>Where it comes from</h2>
      <ul className="sources">
        {SOURCES.map((source) => (
          <li key={source.name}>
            <a href={source.href} target="_blank" rel="noreferrer">
              {source.name}
            </a>
            <p>{source.what}</p>
          </li>
        ))}
      </ul>

      <h2>Good to know</h2>
      <ul>
        <li>
          Babwave hosts no audio or video. Streams play straight from each broadcaster. Older{' '}
          <code>http://</code> radio streams, and anything you record, pass through a small relay
          because browsers require it.
        </li>
        <li>
          Most stations in the directory name a country, and sometimes a region, but no exact
          position. Those are spread across their region or country, so a light in open desert
          means “somewhere in this country”, not a mast at that spot. The player says when a
          location is approximate.
        </li>
        <li>Streams come and go. If one does not answer, try the next one nearby.</li>
        <li>
          Saved stations, playlists, alarms and settings are kept in this browser only. There are
          no accounts.
        </li>
      </ul>

      {REPO_URL && (
        <>
          <h2>Open source</h2>
          <p>
            Babwave is open source. You can read the code, report a problem or run your own copy:{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              {REPO_URL.replace(/^https?:\/\//, '')}
            </a>
            .
          </p>
        </>
      )}
    </PageShell>
  )
}
