export type Role = 'rider' | 'operator'

/** Who is asking. Built only by the session adapter from a verified token. */
export type Actor = { readonly kind: 'anonymous' } | { readonly kind: 'user'; readonly userId: string; readonly role: Role }

export const ANONYMOUS: Actor = { kind: 'anonymous' }

export interface FavouriteStop {
  readonly userId: string
  readonly stopId: string
  readonly savedAt: number
}
