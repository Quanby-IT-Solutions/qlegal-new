import type { NotaryDirectoryEntry } from "@repo/contracts"

import { formatDirectoryLocation } from "@/core/lib/directory-location"

/** The two JuanNotario lists: Book a Notarization (ENPs) and Book a Consultation (lawyers). */
export type JuanNotaryoListMode = "enp" | "lawyers"

export type JuanNotaryoFilter = "all" | "online" | "remote"

/** One professional card on the JuanNotario list, from the live public directory. */
export type JuanNotaryoCard = {
	id: string
	name: string
	initials: string
	location: string
	kind: "enp" | "lawyer"
	online: boolean
	/** Areas of law, at most three. */
	tags: string[]
	/** "Remote · In-person", from the professional's own session modes. */
	sessions: string
	/** "4.9 (12)" or null when there are no reviews yet. */
	rating: string | null
	avatarUrl: string | null
	/** Where Book sends the client after sign-in: the professional's public booking card. */
	bookPath: string
}

const MODE_LABEL: Record<string, string> = {
	remote: "Remote",
	in_person: "In-person",
	hybrid: "Hybrid",
}

/** `searchDirectory` purpose for each list (the same lists /consultation shows). */
export function directoryPurposeFor(mode: JuanNotaryoListMode): "notarization" | "consultation" {
	return mode === "enp" ? "notarization" : "consultation"
}

export function toJuanNotaryoCard(entry: NotaryDirectoryEntry): JuanNotaryoCard {
	const first = entry.firstName.trim()
	const last = entry.lastName.trim()
	const sessions = (entry.availableModes ?? [])
		.map(mode => MODE_LABEL[mode] ?? null)
		.filter((label): label is string => Boolean(label))
	return {
		id: entry.id,
		name: `Atty. ${first} ${last}`.trim(),
		initials: `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || "?",
		location: formatDirectoryLocation(entry),
		// The backend decides ENP vs lawyer; anything not marked `enp` cannot notarize.
		kind: entry.kind === "enp" ? "enp" : "lawyer",
		online: entry.isOnline,
		tags: (entry.legalSpecializations ?? []).filter(Boolean).slice(0, 3),
		sessions: sessions.length > 0 ? sessions.join(" · ") : "Ask when booking",
		rating:
			entry.reviewCount > 0 ? `${entry.rating.toFixed(1)} (${entry.reviewCount})` : null,
		avatarUrl: entry.avatarUrl,
		bookPath: `/u/${encodeURIComponent(entry.id)}?action=book`,
	}
}

/**
 * The cards one list shows. ENP list: commissioned ENPs only (as /consultation?purpose=notarization).
 * Lawyer list: everyone the consultation directory returns (as /consultation).
 */
export function juanNotaryoCards(
	entries: readonly NotaryDirectoryEntry[],
	mode: JuanNotaryoListMode,
	query: string,
	filter: JuanNotaryoFilter
): JuanNotaryoCard[] {
	const q = query.trim().toLowerCase()
	return entries
		.filter(entry => mode !== "enp" || entry.kind === "enp")
		.filter(entry => {
			if (filter === "online") return entry.isOnline
			if (filter === "remote")
				return entry.availableModes.some(m => m === "remote" || m === "hybrid")
			return true
		})
		.map(toJuanNotaryoCard)
		.filter(card => {
			if (!q) return true
			return [card.name, card.location, ...card.tags].join(" ").toLowerCase().includes(q)
		})
}
