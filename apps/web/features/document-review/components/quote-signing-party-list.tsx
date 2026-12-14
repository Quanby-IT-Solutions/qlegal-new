"use client"

import {
	expectedSessionSignerCountForDocumentSigning,
	partySigningStatusApplies,
	type PartySigningStatus,
	type SessionSigningMode,
} from "@repo/contracts"

import {
	formatQuoteSigningPartyDate,
	signingPartyCountForDisplay,
	type SigningPartyStatusInput,
} from "../lib/signing-party-status"
import { SigningPartyStatusList } from "./signing-party-status-list"

export { formatQuoteSigningPartyDate }

/**
 * Live session seats include the ENP, so a matching quote has
 * expectedSessionSignerCount === parties.length + 1. Pre-signed quotes use
 * parties.length. The warning is informational and does not block send.
 * Requester-only uploaders are excluded from the signing-party count.
 */
export function quoteSigningPartyCountMismatch(
	parties: readonly unknown[],
	signingMode: SessionSigningMode,
	expectedSessionSignerCount: number
): boolean {
	if (signingPartyCountForDisplay(parties) === 0) return false
	const implied = expectedSessionSignerCountForDocumentSigning({ mode: signingMode, parties })
	return implied !== expectedSessionSignerCount
}

export function quoteSigningPartyCountWarning(
	parties: readonly unknown[],
	signingMode: SessionSigningMode,
	expectedSessionSignerCount: number
): string {
	const partyCount = signingPartyCountForDisplay(parties)
	const implied = expectedSessionSignerCountForDocumentSigning({ mode: signingMode, parties })
	const partyLabel = partyCount === 1 ? "party" : "parties"
	return `The client listed ${partyCount} signing ${partyLabel}, which calls for ${implied} session signers. This quote is set to ${expectedSessionSignerCount}.`
}

/** ENP may edit per-party status on a pre-signed document with multiple parties. */
export function quotePartySigningStatusEditable(
	signingMode: SessionSigningMode,
	parties: readonly SigningPartyStatusInput[],
	partyStructure?: string | null
): boolean {
	// Requester-only uploaders are not signers — a lone principal must not get a
	// second Pre-signed / Unsigned control beside the document-level Signed card.
	if (signingPartyCountForDisplay(parties) < 2) return false
	return partySigningStatusApplies({
		mode: signingMode,
		partyStructure: partyStructure === "individual" ? "individual" : "multiple",
	})
}

export function QuoteSigningPartyList({
	parties,
	signingMode,
	expectedSessionSignerCount,
	notarizationMode = null,
	partyStructure = null,
	editable = false,
	disabled = false,
	onPartySigningStatusChange,
	onPartySignedFactsChange,
}: {
	parties: readonly SigningPartyStatusInput[]
	signingMode: SessionSigningMode
	expectedSessionSignerCount: number
	/** The document's own mode from the upload, when set. */
	notarizationMode?: string | null
	partyStructure?: string | null
	editable?: boolean
	disabled?: boolean
	onPartySigningStatusChange?: (partyIndex: number, status: PartySigningStatus) => void
	onPartySignedFactsChange?: (
		partyIndex: number,
		patch: { signedAt?: string; signedLocation?: string }
	) => void
}) {
	if (signingPartyCountForDisplay(parties) === 0) return null
	const mismatch = quoteSigningPartyCountMismatch(parties, signingMode, expectedSessionSignerCount)
	const canEdit =
		editable && quotePartySigningStatusEditable(signingMode, parties, partyStructure)

	return (
		<div className="space-y-2">
			<SigningPartyStatusList
				parties={parties}
				signingMode={signingMode}
				heading="Client signing parties"
				notarizationMode={notarizationMode}
				editable={canEdit}
				disabled={disabled}
				onPartySigningStatusChange={onPartySigningStatusChange}
				onPartySignedFactsChange={canEdit ? onPartySignedFactsChange : undefined}
			/>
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
