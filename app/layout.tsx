import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { DATA_CREDIT, NOT_AFFILIATED } from '@/adapters/presenters/attribution'
import { AuthNav } from '@/ui/auth-nav'
import { TRPCReactProvider } from '@/ui/trpc/client'
import { signOut } from './_actions/session'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Tram stop departures', template: '%s · Tram stop departures' },
  description: 'Departures and disruption notices for two tram lines, on open timetable data. A demonstration project.',
}

const NO_SCRIPT_CSS = `body > div[hidden][id^="S:"] { display: block; order: 1; box-sizing: border-box; width: 100%; max-width: 64rem; margin: 0 auto; padding: 0 1rem 3rem; }
.site-footer { order: 2; }
template[id^="B:"] + * { display: none; }`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Without JavaScript React cannot move streamed <Suspense> content into place: it stays in hidden divs after the
            footer. Show it there, between main and the footer, and hide the loading text it was meant to replace. */}
        <noscript>
          <style>{NO_SCRIPT_CSS}</style>
        </noscript>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <TRPCReactProvider>
          <header className="site-header">
            <div className="wrap header-row">
              <Link href="/" className="site-name">
                Tram stop departures
              </Link>
              <nav aria-label="Main">
                <ul>
                  <li>
                    <Link href="/">Lines</Link>
                  </li>
                  <li>
                    <Link href="/notices">Notices</Link>
                  </li>
                  <li>
                    <Link href="/saved">Saved stops</Link>
                  </li>
                  <li>
                    <AuthNav signOut={signOut} />
                  </li>
                </ul>
              </nav>
            </div>
          </header>
          <main id="main" className="wrap" tabIndex={-1}>
            {children}
          </main>
        </TRPCReactProvider>
        <footer className="site-footer">
          <div className="wrap">
            <p>{DATA_CREDIT}</p>
            <p>{NOT_AFFILIATED}</p>
            <p>
              <Link href="/accessibility">Accessibility</Link> · <a href="/api/v1/openapi.json">API (OpenAPI 3.1)</a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  )
}
