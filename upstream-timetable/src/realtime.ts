/** Simulated real time: the fixture has no live feed, so each trip gets a fixed, made-up state derived from its id. */
export type RealtimeState = 'SCHEDULED' | 'UPDATED' | 'CANCELED'

export interface SimulatedRealtime {
  readonly realtime: boolean
  readonly realtimeState: RealtimeState
  /** Seconds late; 0 when on time or cancelled. */
  readonly delay: number
}

/** 32-bit FNV-1a: small, stable across runs and platforms. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** About 1 trip in 40 cancelled; of the rest 60 % on time, 30 % 1 to 4 minutes late, 10 % without real-time data. */
export function simulateRealtime(tripId: string): SimulatedRealtime {
  const h = fnv1a(tripId)
  if (h % 40 === 0) return { realtime: true, realtimeState: 'CANCELED', delay: 0 }
  const bucket = (h >>> 8) % 10
  if (bucket < 6) return { realtime: true, realtimeState: 'UPDATED', delay: 0 }
  if (bucket < 9) return { realtime: true, realtimeState: 'UPDATED', delay: (1 + ((h >>> 16) % 4)) * 60 }
  return { realtime: false, realtimeState: 'SCHEDULED', delay: 0 }
}
