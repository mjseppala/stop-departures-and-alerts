import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { NoticeList } from '@/ui/notice-list'
import { getActor } from '@/main/request'
import { noticesScreen } from '@/main/screens'

export const metadata: Metadata = { title: 'Disruption notices' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default function NoticesPage({ searchParams }: Props) {
  return (
    <>
      <h1>Disruption notices</h1>
      <Suspense fallback={<p>Loading notices…</p>}>
        <Notices searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Notices({ searchParams }: Props) {
  const raw = (await searchParams).cursor
  const cursor = typeof raw === 'string' ? raw : undefined
  const screen = await noticesScreen(await getActor(), cursor)
  if (screen.kind !== 'ok') return <p className="notice notice-warning">Notices cannot be shown right now. Try again in a minute.</p>
  const { items, nextCursor } = screen.view
  return (
    <>
      {items.length === 0 ? <p>No active notices.</p> : <NoticeList notices={items} />}
      <nav aria-label="Pages of notices" className="pager">
        {cursor && <Link href="/notices">Newest</Link>}
        {nextCursor && <Link href={`/notices?cursor=${encodeURIComponent(nextCursor)}`}>Older</Link>}
      </nav>
    </>
  )
}
