import { createFileRoute } from '@tanstack/react-router'
import { PageShell } from '#/components/PageShell'
import { CONTACT_EMAIL, REPO_URL } from '#/lib/site'

export const Route = createFileRoute('/contact')({
  head: () => ({ meta: [{ title: 'Contact — Babwave' }] }),
  component: Contact,
})

function Contact() {
  return (
    <PageShell title="Contact">
      <h2>A station is wrong or missing</h2>
      <p>
        Babwave shows what the public directories list, so the fix that lasts is at the source.
        Radio stations can be added or corrected by anyone at{' '}
        <a href="https://www.radio-browser.info" target="_blank" rel="noreferrer">radio-browser.info</a>
        ; TV channels are maintained at{' '}
        <a href="https://github.com/iptv-org/iptv" target="_blank" rel="noreferrer">iptv-org</a>.
        Changes reach Babwave the next time its catalogue is refreshed.
      </p>

      <h2>Something in Babwave is broken</h2>
      {REPO_URL ? (
        <p>
          Please open an issue on the project page:{' '}
          <a href={`${REPO_URL.replace(/\/$/, '')}/issues`} target="_blank" rel="noreferrer">
            {REPO_URL.replace(/^https?:\/\//, '')}
          </a>
          . Saying which station, which browser and what you expected helps a great deal.
        </p>
      ) : (
        <p>Babwave is open-source software. Problems are best reported on the project’s code page.</p>
      )}

      {CONTACT_EMAIL && (
        <>
          <h2>Anything else</h2>
          <p>
            Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </>
      )}
    </PageShell>
  )
}
