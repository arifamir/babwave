import { createFileRoute } from '@tanstack/react-router'
import { PageShell } from '#/components/PageShell'

export const Route = createFileRoute('/privacy')({
  head: () => ({ meta: [{ title: 'Privacy — Babwave' }] }),
  component: Privacy,
})

function Privacy() {
  return (
    <PageShell
      title="Privacy"
      intro="Babwave has no accounts, no advertising and no analytics. This page says what does leave your device, and to whom."
    >
      <h2>What stays in your browser</h2>
      <p>
        Saved stations, your own stations and playlists, alarms, hidden stations, volume and
        language are stored in your browser’s local storage. They are never sent to us. Clearing
        your browser data removes them.
      </p>

      <h2>Who your browser contacts</h2>
      <p>Using Babwave means your browser connects to other services. Each of them sees your IP address and basic technical details, as any website does.</p>
      <ul>
        <li><strong>Broadcasters.</strong> When you play a station or channel, the audio or video comes directly from the broadcaster’s server, and station logos load from the address the broadcaster listed.</li>
        <li><strong>Esri</strong>, for the satellite imagery and place names on the globe.</li>
        <li><strong>Open-Meteo</strong>, for the weather shown under the station you are tuned to. It receives that station’s approximate coordinates, not yours.</li>
        <li><strong>RainViewer</strong>, only while the rain layer is switched on.</li>
        <li><strong>Google Fonts</strong>, for the typefaces.</li>
        <li><strong>Google Cast</strong>, only if you choose to play on a TV or speaker.</li>
      </ul>

      <h2>What passes through this site’s server</h2>
      <ul>
        <li><strong>Some audio.</strong> Stations that only offer an <code>http://</code> stream, and any station while you record it, are relayed through this site’s server, because browsers require it. The relay passes the audio along and keeps nothing.</li>
        <li><strong>Playlist links.</strong> If you add a playlist by link, the server fetches that link for you and returns its contents.</li>
        <li><strong>AI picks.</strong> If this copy of Babwave has an AI service connected, the sentence you type into AI picks is sent to that service to be turned into a search. Nothing else about you is included. The language, mood and genre buttons send nothing.</li>
        <li><strong>Listening now.</strong> To show which stations other people are on, your browser tells our server about once a minute which station it is playing, with a random code made up for that browser tab. The code is not linked to you, is kept only in memory, and is forgotten a couple of minutes after you stop or close the tab.</li>
        <li><strong>Song titles.</strong> To show what a station is playing, our server asks the station on your behalf.</li>
        <li><strong>History, passport and scores.</strong> What you listened to, the countries you have heard and your game scores stay in your browser. Clearing your browser data removes them.</li>
      </ul>
      <p>
        Like any web server, the one hosting this site may keep short-lived technical logs
        (addresses, times, pages requested) for security and troubleshooting.
      </p>

      <h2>Cookies</h2>
      <p>Babwave sets no cookies.</p>

      <p className="note">
        Babwave is open-source software and anyone can run a copy. The person or organisation
        running this copy is responsible for it, and may have added to these terms.
      </p>
    </PageShell>
  )
}
