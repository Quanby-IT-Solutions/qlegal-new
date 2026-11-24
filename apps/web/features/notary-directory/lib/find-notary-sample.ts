/** Find a Lawyer UI helpers — maps directory API entries for the featured cards. */

import { CONSULTATION_RATE_PHP_PER_STEP, type NotaryDirectoryEntry } from "@repo/contracts"

import { formatDirectoryLocation, getDirectoryLocation } from "@/core/lib/directory-location"

export interface FindNotarySample {
	id: string
	displayName: string
	title: string
	/** Practice area shown under the name */
	commissionArea: string
	city: string
	province: string
	rating: number
	reviewCount: number
	/** Directory base fee (PHP) per notarization document. */
	notarizationRate: number
	/** Consultation rate in PHP — fixed product rate for Find a Lawyer. */
	consultationRate: number
	/** Short availability label, e.g. "Online now" */
	availabilityLabel: string
	isOnline: boolean
	isAvailableSoon: boolean
	/** Portrait URL when the lawyer has a profile image; otherwise empty for initials fallback. */
	avatarUrl: string
	initials: string
	bio: string
	availableModes: NotaryDirectoryEntry["availableModes"]
	paymentCancellationPolicy?: string | null
}

function initialsFor(firstName: string, lastName: string): string {
	return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "?"
}

function availabilityLabelFor(entry: NotaryDirectoryEntry): string {
	if (entry.isOnline) return "Online now"
	if (entry.availableModes.includes("remote")) return "Remote · book a slot"
	if (entry.availableModes.includes("hybrid")) return "Hybrid · book a slot"
	if (entry.availableModes.includes("in_person")) return "In-person · book a slot"
	return "Book a slot"
}

/** Map a certified lawyer from `/appointments/directory` into the Find a Lawyer card model. */
export function mapDirectoryEntryToFindNotary(entry: NotaryDirectoryEntry): FindNotarySample {
	const commissionArea = formatDirectoryLocation(entry)
	const location = getDirectoryLocation(entry)
	const avatar = entry.avatarUrl?.trim() ?? ""

	return {
		id: entry.id,
		displayName: `Atty. ${entry.firstName} ${entry.lastName}`.trim(),
		title: "Lawyer",
		commissionArea,
		city: entry.city,
		province: entry.province,
		rating: entry.rating,
		reviewCount: entry.reviewCount,
		notarizationRate: entry.baseFee,
		consultationRate: CONSULTATION_RATE_PHP_PER_STEP,
		availabilityLabel: availabilityLabelFor(entry),
		isOnline: entry.isOnline,
		isAvailableSoon: entry.isOnline || entry.availableModes.length > 0,
		avatarUrl: avatar,
		initials: initialsFor(entry.firstName, entry.lastName),
		availableModes: entry.availableModes,
		paymentCancellationPolicy: entry.paymentCancellationPolicy,
		bio: `${location ? `Lawyer based in ${location.label}. ` : ""}Available for consultation${
			entry.availableModes.length > 0
				? ` via ${entry.availableModes
						.map(mode =>
							mode === "in_person" ? "in-person" : mode === "remote" ? "remote" : "hybrid"
						)
						.join(", ")}`
				: ""
		}.`,
	}
}

export function formatPhpRate(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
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
