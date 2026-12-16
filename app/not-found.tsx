import Link from 'next/link'

export default function NotFound() {
  return (
    <>
      <h1>Not found</h1>
      <p>There is no such page, stop or line here.</p>
      <p>
        <Link href="/">Back to the lines</Link>
      </p>
    </>
  )
}
