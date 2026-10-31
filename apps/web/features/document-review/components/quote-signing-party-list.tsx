"use client"

import {
	expectedSessionSignerCountForDocumentSigning,
	signingPartyDisplayName,
	signingPartyRoleLabel,
	type DocumentSigningPartyDetail,
	type SessionSigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"

type QuoteSigningParty = Omit<
	Pick<
		DocumentSigningPartyDetail,
		| "name"
		| "role"
		| "firstName"
		| "middleName"
		| "lastName"
		| "suffix"
		| "signedAt"
		| "signedLocation"
		| "signingStatus"
	>,
	"role"
> & {
	/** Legacy rows may still say `enp` until the data migration runs. */
	role?: string | null
}

/** Calendar date for a client-supplied signedAt, stable across time zones. */
export function formatQuoteSigningPartyDate(value: string): string {
	const trimmed = value.trim()
	const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
	if (dateOnly) {
		const year = Number(dateOnly[1])
		const month = Number(dateOnly[2])
		const day = Number(dateOnly[3])
		return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-PH", {
			dateStyle: "medium",
			timeZone: "UTC",
		})
	}
	const date = new Date(trimmed)
	if (Number.isNaN(date.getTime())) return trimmed
	return date.toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "UTC" })
}

function partyLine(
	party: QuoteSigningParty,
	index: number,
	signingMode: SessionSigningMode
): string {
	const place = party.signedLocation?.trim() ?? ""
	const parts = [signingPartyDisplayName(party), signingPartyRoleLabel(party.role, index)]
	if (place) parts.push(place)
	if (signingMode === "pre_signed" && party.signedAt?.trim()) {
		parts.push(formatQuoteSigningPartyDate(party.signedAt))
	}
	return parts.join(" — ")
}

/** Label shown to the ENP. Older rows have no status and stay blank. */
export function partySigningStatusBadgeLabel(status: string | null | undefined): string | null {
	if (status === "pre_signed") return "Pre-signed"
	if (status === "to_sign") return "To sign (signs during session)"
	return null
}

/**
 * Live session seats include the ENP, so a matching quote has
 * expectedSessionSignerCount === parties.length + 1. Pre-signed quotes use
 * parties.length. The warning is informational and does not block send.
 */
export function quoteSigningPartyCountMismatch(
	parties: readonly unknown[],
	signingMode: SessionSigningMode,
	expectedSessionSignerCount: number
): boolean {
	if (parties.length === 0) return false
	const implied = expectedSessionSignerCountForDocumentSigning({ mode: signingMode, parties })
	return implied !== expectedSessionSignerCount
}

export function quoteSigningPartyCountWarning(
	parties: readonly unknown[],
	signingMode: SessionSigningMode,
	expectedSessionSignerCount: number
): string {
	const partyCount = parties.length
	const implied = expectedSessionSignerCountForDocumentSigning({ mode: signingMode, parties })
	const partyLabel = partyCount === 1 ? "party" : "parties"
	return `The client listed ${partyCount} signing ${partyLabel}, which calls for ${implied} session signers. This quote is set to ${expectedSessionSignerCount}.`
}

export function QuoteSigningPartyList({
	parties,
	signingMode,
	expectedSessionSignerCount,
}: {
	parties: readonly QuoteSigningParty[]
	signingMode: SessionSigningMode
	expectedSessionSignerCount: number
}) {
	if (parties.length === 0) return null
	const mismatch = quoteSigningPartyCountMismatch(parties, signingMode, expectedSessionSignerCount)

	return (
		<div className="space-y-2">
			<p className="text-sm font-medium">Client signing parties</p>
			<ul className="text-muted-foreground space-y-1 text-xs leading-relaxed">
				{parties.map((party, index) => {
					const statusLabel = partySigningStatusBadgeLabel(party.signingStatus)
					return (
						<li key={`${party.name}-${index}`} className="flex flex-wrap items-center gap-2">
							<span>{partyLine(party, index, signingMode)}</span>
							{statusLabel ? (
								<Badge variant={party.signingStatus === "to_sign" ? "secondary" : "outline"}>
									{statusLabel}
								</Badge>
							) : null}
						</li>
					)
				})}
			</ul>
			{mismatch ? (
				<p
					role="status"
					className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:text-amber-100"
				>
					{quoteSigningPartyCountWarning(parties, signingMode, expectedSessionSignerCount)}
				</p>
			) : null}
		</div>
	)
}
