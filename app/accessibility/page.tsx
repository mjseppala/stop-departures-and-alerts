import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Accessibility' }

export default function AccessibilityPage() {
  return (
    <article className="prose">
      <h1>Accessibility</h1>
      <p>This is a demonstration project. It aims at WCAG 2.2 level AA for its own pages; it has not been audited by anyone outside the project.</p>
      <h2>What is tested</h2>
      <ul>
        <li>Every end-to-end journey (Playwright, Chromium) runs an automated axe scan of each page it opens and fails on any violation it reports.</li>
        <li>One journey uses the keyboard only: skip link, navigation, sign-in, saving a stop and removing it.</li>
        <li>The forms work with JavaScript switched off, and each error is tied to its field.</li>
      </ul>
      <h2>How the pages are built</h2>
      <ul>
        <li>Plain HTML first: headings in order, a real table with header cells for departures, times in a time element.</li>
        <li>Status in words (&ldquo;3 min late&rdquo;, &ldquo;cancelled&rdquo;), never by colour alone.</li>
        <li>The departure board refreshes every 30 seconds without moving focus; the change is announced politely.</li>
        <li>Visible focus, text contrast of at least 4.5:1, layout that reflows to 320 pixels, and no animation when reduced motion is asked for.</li>
      </ul>
      <h2>Known limits</h2>
      <ul>
        <li>Automated scans find only part of the possible problems; no screen-reader test with real users has been done.</li>
        <li>The stop search needs JavaScript; without it, stops are reached through the line pages.</li>
        <li>Only Chromium is tested.</li>
      </ul>
      <h2>Feedback</h2>
      <p>Report an accessibility problem as an issue in the project&apos;s source repository.</p>
    </article>
  )
}
