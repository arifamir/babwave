import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

const PAGES = [
  { to: '/about', label: 'About & sources' },
  { to: '/faq', label: 'Questions' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
  { to: '/contact', label: 'Contact' },
] as const

/** The frame shared by the text pages: a way back, a title, and links to the others. */
export function PageShell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="space min-h-dvh px-5 py-10">
      <div className="mx-auto max-w-xl">
        <Link to="/" className="readout inline-flex items-center gap-1.5">
          <ArrowLeft className="size-3.5" /> Back to the globe
        </Link>

        <h1 className="mt-8 font-display text-4xl font-bold tracking-tight text-balance">{title}</h1>
        {intro && <p className="mt-4 text-muted-foreground">{intro}</p>}

        <div className="page-body mt-8">{children}</div>

        <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/10 pt-5" aria-label="Pages">
          {PAGES.map((page) => (
            <Link key={page.to} to={page.to} className="readout" activeProps={{ className: 'readout text-foreground' }}>
              {page.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  )
}
