'use client'

/** Unknown errors: a generic message only; details stay in the server log (TM-I-05). */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert">
      <h1>Something went wrong</h1>
      <p>The page could not be shown. Please try again.</p>
      <button type="button" onClick={() => retry()}>
        Try again
      </button>
    </div>
  )
}
