"use client"

import {
	expectedSessionSignerCountForDocumentSigning,
	type SessionSigningMode,
} from "@repo/contracts"

import {
	formatQuoteSigningPartyDate,
	type SigningPartyStatusInput,
} from "../lib/signing-party-status"
import { SigningPartyStatusList } from "./signing-party-status-list"

export { formatQuoteSigningPartyDate }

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
	notarizationMode = null,
}: {
	parties: readonly SigningPartyStatusInput[]
	signingMode: SessionSigningMode
	expectedSessionSignerCount: number
	/** The document's own mode from the upload, when set. */
	notarizationMode?: string | null
}) {
	if (parties.length === 0) return null
	const mismatch = quoteSigningPartyCountMismatch(parties, signingMode, expectedSessionSignerCount)

	return (
		<div className="space-y-2">
			<SigningPartyStatusList
				parties={parties}
				signingMode={signingMode}
				heading="Client signing parties"
				notarizationMode={notarizationMode}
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
