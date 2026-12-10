import { createFileRoute } from '@tanstack/react-router'
import { PageShell } from '#/components/PageShell'

export const Route = createFileRoute('/terms')({
  head: () => ({ meta: [{ title: 'Terms — Babwave' }] }),
  component: Terms,
})

function Terms() {
  return (
    <PageShell title="Terms" intro="The short version: Babwave is a free directory and player, offered as it is.">
      <h2>What Babwave is</h2>
      <p>
        Babwave is a way to find and play radio stations and TV channels that broadcasters publish
        openly on the internet. It lists them from public community directories. It does not host,
        store or control any broadcast, and is not affiliated with the broadcasters.
      </p>

      <h2>The broadcasts</h2>
      <p>
        Every station and channel belongs to its broadcaster, who decides what is aired and who may
        listen. Stations can be wrong, offline, or unavailable where you are. If you are a
        broadcaster and want a listing changed or removed, the most effective route is the
        directory it comes from (Radio Browser for radio, iptv-org for television); you can also
        write to whoever runs this copy of Babwave.
      </p>

      <h2>Using it fairly</h2>
      <ul>
        <li>Recordings and postcards are for your own personal use. Do not redistribute broadcasts you do not have the rights to.</li>
        <li>Only add playlists and streams you are allowed to use.</li>
        <li>Do not use the site’s relay or other features to overload it or to reach things they were not made for.</li>
      </ul>

      <h2>No warranty</h2>
      <p>
        Babwave is provided as it is, without any guarantee that it will be available, accurate or
        suitable for a particular purpose. Do not rely on the radio alarm for anything important,
        and do not operate the app while driving: set it up before you move.
      </p>

      <p className="note">
        Babwave is open-source software and anyone can run a copy. The person or organisation
        running this copy is responsible for it, and may have added to these terms.
      </p>
    </PageShell>
  )
}
