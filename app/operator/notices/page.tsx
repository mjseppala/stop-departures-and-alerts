import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getActor } from '@/main/request'
import { operatorScreen } from '@/main/screens'
import { PublishNoticeForm } from '@/ui/forms'
import { publishNotice } from '../../_actions/notices'

export const metadata: Metadata = { title: 'Publish a notice', robots: { index: false } }

export default function OperatorNoticesPage() {
  return (
    <>
      <h1>Publish a disruption notice</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Operator />
      </Suspense>
    </>
  )
}

/** What to show is chosen here; who may publish is decided by the use case when the form is sent. */
async function Operator() {
  const screen = await operatorScreen(await getActor())
  if (screen.kind === 'forbidden') return <p role="alert">403: only operators can publish notices.</p>
  if (screen.kind !== 'ok') return <p className="notice notice-warning">The form cannot be shown right now. Try again in a minute.</p>
  return (
    <div className="card narrow">
      <PublishNoticeForm action={publishNotice} lines={screen.view.lines} defaults={screen.view.defaults} />
    </div>
  )
}
