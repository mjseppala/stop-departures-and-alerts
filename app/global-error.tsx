'use client'
import './globals.css'

/** Replaces the root layout when it fails, so it brings its own html and body. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <main id="main" className="wrap" role="alert">
          <h1>Something went wrong</h1>
          <p>The page could not be shown. Please try again.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
