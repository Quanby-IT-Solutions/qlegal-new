/** Find a Notary UI helpers — maps directory API entries for the featured cards. */

import type { NotaryDirectoryEntry } from "@repo/contracts"

import {
	getSampleEnpReviews,
	type EnpSampleReview,
} from "@/features/profile/lib/enp-sample-reviews"

export interface FindNotarySample {
	id: string
	displayName: string
	title: string
	/** Commission / practice area shown under the name */
	commissionArea: string
	city: string
	province: string
	rating: number
	reviewCount: number
	/** Consultation rate in PHP — fixed product rate for Find a Notary. */
	consultationRate: number
	/** Short availability label, e.g. "Remote available" */
	availabilityLabel: string
	isAvailableSoon: boolean
	availableModes: NotaryDirectoryEntry["availableModes"]
	/** Portrait URL (dicebear fallback when the account has no photo). */
	avatarUrl: string
	initials: string
	bio: string
}

export type FindNotarySampleReview = EnpSampleReview

const DEFAULT_CONSULTATION_RATE_PHP = 50

function avatarFor(seed: string) {
	return `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(seed)}&backgroundColor=e8eef7`
}

function initialsFor(firstName: string, lastName: string): string {
	return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "?"
}

function availabilityLabelFor(modes: NotaryDirectoryEntry["availableModes"]): string {
	if (modes.includes("remote")) return "Remote available"
	if (modes.includes("hybrid")) return "Hybrid available"
	if (modes.includes("in_person")) return "In-person available"
	return "Available for booking"
}

/** Map a certified ENP from `/appointments/directory` into the Find a Notary card model. */
export function mapDirectoryEntryToFindNotary(entry: NotaryDirectoryEntry): FindNotarySample {
	const commissionArea = entry.province || entry.city || "Philippines"
	const city = entry.city || entry.province || "Philippines"
	const seed = `${entry.firstName}${entry.lastName}${entry.id}`

	return {
		id: entry.id,
		displayName: `Atty. ${entry.firstName} ${entry.lastName}`.trim(),
		title: "Notarial Lawyer",
		commissionArea,
		city,
		province: entry.province || entry.city || "Philippines",
		rating: entry.rating,
		reviewCount: entry.reviewCount,
		consultationRate: DEFAULT_CONSULTATION_RATE_PHP,
		availabilityLabel: availabilityLabelFor(entry.availableModes),
		isAvailableSoon: entry.availableModes.length > 0,
		availableModes: entry.availableModes,
		avatarUrl: entry.avatarUrl?.trim() ? entry.avatarUrl : avatarFor(seed),
		initials: initialsFor(entry.firstName, entry.lastName),
		bio: `Registered ENP serving ${city}. Available for ${
			entry.availableModes.length > 0
				? entry.availableModes
						.map(mode =>
							mode === "in_person" ? "in-person" : mode === "remote" ? "remote" : "hybrid"
						)
						.join(", ")
				: "notarization"
		} sessions.`,
	}
}

export function formatPhpRate(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

/** Sample client reviews for a featured notary (UI demo only until reviews API exists). */
export function getFindNotarySampleReviews(notaryId: string): FindNotarySampleReview[] {
	const all = getSampleEnpReviews()
	let hash = 0
	for (let i = 0; i < notaryId.length; i++) {
		hash = (hash * 31 + notaryId.charCodeAt(i)) >>> 0
	}
	const offset = hash % all.length
	const rotated = [...all.slice(offset), ...all.slice(0, offset)]
	const count = 4 + (hash % 3)
	return rotated.slice(0, count).map((review, index) => ({
		...review,
		id: `${notaryId}-review-${index + 1}`,
	}))
}

export type FindNotaryLayout = "list" | "grid"

const FIND_NOTARY_LAYOUT_KEY = "qlegal.find-notary.layout"

export function readFindNotaryLayout(): FindNotaryLayout {
	if (typeof window === "undefined") return "grid"
	const stored = window.localStorage.getItem(FIND_NOTARY_LAYOUT_KEY)
	return stored === "list" ? "list" : "grid"
}

export function writeFindNotaryLayout(layout: FindNotaryLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(FIND_NOTARY_LAYOUT_KEY, layout)
}
