import type { PublicProfile } from "@repo/contracts"

import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

export type PublicProfileOffers = PublicProfile["offers"]

export type PublicProfileAction = "message" | "book"

/** Same-site path of one public page. The id is a path segment, so it is encoded. */
export function publicProfilePath(userId: string): string {
	return `/u/${encodeURIComponent(userId)}`
}

/** Message needs an account: sign in, then come back to this page with the chat reopened. */
export function publicProfileMessageReturnPath(userId: string): string {
	return `${publicProfilePath(userId)}?action=message`
}

/** Guest entry for **Message**. Mirrors `profileChatAuthPath`, but returns to `/u/{id}`. */
export function publicProfileMessageAuthPath(userId: string): string {
	return `/login?redirect=${encodeURIComponent(publicProfileMessageReturnPath(userId))}`
}

/**
 * Where a guest lands after signing up or in from the booking dialog: this page, with the purpose
 * and the slot they picked so the dialog can reopen on it.
 */
export function publicProfileBookReturnHref(input: {
	userId: string
	purpose: BookingPurpose
	scheduledAtIso: string
}): string {
	const params = new URLSearchParams()
	params.set("action", "book")
	params.set("purpose", input.purpose)
	params.set("slot", input.scheduledAtIso)
	return `${publicProfilePath(input.userId)}?${params.toString()}`
}

export function offeredPurposes(offers: PublicProfileOffers): BookingPurpose[] {
	const purposes: BookingPurpose[] = []
	// Notarization first: it is the default tab for an ENP that offers both.
	if (offers.notarization) purposes.push("notarization")
	if (offers.consultation) purposes.push("consultation")
	return purposes
}

function isBookingPurpose(value: string | null | undefined): value is BookingPurpose {
	return value === "notarization" || value === "consultation"
}

/**
 * The tab that opens first. `?purpose=` picks it only when that purpose is offered; anything
 * else (missing, unknown, not offered) falls back to the first offered one, Notarization for an
 * ENP that offers both.
 */
export function resolvePublicProfilePurpose(
	offers: PublicProfileOffers,
	requested: string | null | undefined
): BookingPurpose {
	const offered = offeredPurposes(offers)
	if (isBookingPurpose(requested) && offered.includes(requested)) return requested
	return offered[0] ?? "consultation"
}

export interface PublicProfileIntent {
	action: PublicProfileAction
	/** Only meaningful for `book`; already checked against what the page offers. */
	purpose: BookingPurpose | null
	/** Only meaningful for `book`; an ISO instant, checked against the open slots later. */
	slot: string | null
}

/** Strict ISO instant, e.g. `2026-11-17T02:00:00.000Z`. Rejects anything `Date` merely tolerates. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/

export function normalizeSlotParam(value: string | null | undefined): string | null {
	const slot = value?.trim()
	if (!slot || slot.length > 40 || !ISO_INSTANT.test(slot)) return null
	const date = new Date(slot)
	if (Number.isNaN(date.getTime())) return null
	return date.toISOString()
}

/**
 * Reads `?action=message|book` (plus `purpose`, `slot`). Unknown or malformed values yield `null`
 * so the caller strips them and opens nothing.
 */
export function parsePublicProfileIntent(
	params: { get(name: string): string | null },
	offers: PublicProfileOffers
): PublicProfileIntent | null {
	const action = params.get("action")
	if (action === "message") return { action, purpose: null, slot: null }
	if (action !== "book") return null
	const requested = params.get("purpose")
	const offered = offeredPurposes(offers)
	const purpose = isBookingPurpose(requested) && offered.includes(requested) ? requested : null
	return { action, purpose, slot: normalizeSlotParam(params.get("slot")) }
}

/** The params this page owns. Everything else in the query string is left alone when stripping. */
const INTENT_PARAMS = ["action", "slot"] as const

/** Query string with the one-shot params removed. `purpose` goes only when an action was present. */
export function stripPublicProfileIntentParams(search: string): string {
	const params = new URLSearchParams(search)
	const hadAction = params.has("action")
	for (const name of INTENT_PARAMS) params.delete(name)
	if (hadAction) params.delete("purpose")
	return params.toString()
}

/** Absolute public URL of a page, for the `/profile` card and metadata. */
export function publicProfileAbsoluteUrl(baseUrl: string, userId: string): string {
	return `${baseUrl.replace(/\/+$/, "")}${publicProfilePath(userId)}`
}
