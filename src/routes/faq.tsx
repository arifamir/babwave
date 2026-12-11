import { createFileRoute } from '@tanstack/react-router'
import { PageShell } from '#/components/PageShell'

export const Route = createFileRoute('/faq')({
  head: () => ({ meta: [{ title: 'Questions — Babwave' }] }),
  component: Faq,
})

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: 'How do I tune in?',
    a: 'Drag the globe and let go. Whatever station sits inside the ring in the middle starts playing. You can also tap any light directly, search by name, place or genre, or browse by country.',
  },
  {
    q: 'What does the lock do?',
    a: 'It keeps the current station playing while you carry on exploring the globe. Unlock it and the globe goes back to tuning in wherever you stop.',
  },
  {
    q: 'A station will not play. Why?',
    a: 'Stations change their stream addresses, go off air, or only allow listeners in their own country. Try the next one nearby. If a station is clearly dead you can hide it from the “…” menu in the player; hidden stations can be brought back from the main menu.',
  },
  {
    q: 'Why is a station in the middle of nowhere?',
    a: 'Most stations tell the directory which country they are in but not exactly where. Those are spread across their region or country so that every part of the globe has something to find. The player marks these as an approximate location.',
  },
  {
    q: 'Why do many TV channels fail?',
    a: 'TV streams are stricter than radio. Many only answer to their own website or app, and a browser cannot work around that. Channels that allow it play fine.',
  },
  {
    q: 'Can I record a station?',
    a: 'Yes, for most radio stations: press the record button in the player, press it again to stop, then download the file. It is the broadcaster’s original audio. Recordings are for your own listening.',
  },
  {
    q: 'How does the alarm work?',
    a: 'Open the moon button in the player, choose a time, and the station you are playing becomes your alarm. A web page can only ring while its tab is open, so leave Babwave open and your device awake.',
  },
  {
    q: 'What are AI picks?',
    a: 'You describe what you feel like and get a list of stations to match. The language, mood and genre buttons work everywhere; pick a language first to narrow the others. Only stations that state their language are included when you do. The free-text box needs whoever runs this copy of Babwave to have connected an AI service.',
  },
  {
    q: 'Can I add my own stations?',
    a: 'Yes. In Library, “My stations” takes a name and a stream address, and “Playlists” takes an M3U file or link. Both stay in your browser.',
  },
  {
    q: 'What are the things to try in the menu?',
    a: '“Sunrise radio” tunes to a station where the sun is just coming up. “Radio journey” flies between two countries and plays a station from each country on the way. “Guess where” plays a mystery station for you to find on the globe, five rounds, scored by distance.',
  },
  {
    q: 'What is the passport?',
    a: 'Every country you listen to is added to the Passport in your Library, with a count of how much of the world you have heard. It lives in your browser, like your history and saved stations.',
  },
  {
    q: 'Why is part of the globe dark?',
    a: 'That is where it is night right now. The shading moves as the earth turns, and the player shows the local time at the station. You can switch it off under “Day and night” in the menu.',
  },
  {
    q: 'Are there keyboard shortcuts?',
    a: 'Space plays or stops, the left and right arrows change station, / jumps to search, M mutes, L locks the station, S surprises you, and F makes TV full screen.',
  },
  {
    q: 'Can I put a station on my own website?',
    a: 'Yes. In the player’s “more” menu choose “Copy embed code” and paste it into your page. It shows a small player for that one station.',
  },
  {
    q: 'Can I install Babwave as an app?',
    a: 'Yes. On a phone use your browser’s “Add to Home Screen”; in Chrome or Edge on a computer use “Install”. It still needs an internet connection, because everything it plays is live.',
  },
  {
    q: 'Does Babwave cost anything or need an account?',
    a: 'No. There is nothing to sign up for, and everything you save stays on your device.',
  },
]

function Faq() {
  return (
    <PageShell title="Questions">
      <dl className="faq">
        {QUESTIONS.map(({ q, a }) => (
          <div key={q}>
            <dt>{q}</dt>
            <dd>{a}</dd>
          </div>
        ))}
      </dl>
    </PageShell>
  )
}
