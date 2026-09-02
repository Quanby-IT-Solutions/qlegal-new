"use client"

import type { SessionSignerRole, SigningMode } from "@repo/contracts"

import { QUOTE_SIGNING_MODE_LABELS } from "./quote-signing-mode-field"

function resolveSignerCount(
	expectedSessionSignerCount?: number,
	sessionSignerRoles?: SessionSignerRole[]
): number {
	if (sessionSignerRoles?.length) return sessionSignerRoles.length
	if (typeof expectedSessionSignerCount === "number" && expectedSessionSignerCount >= 2) {
		return expectedSessionSignerCount
	}
	return 2
}

export function formatQuoteSignerCountLabel(
	count: number,
	signingMode: SigningMode = "live"
): string {
	if (signingMode === "pre_signed") {
		if (count === 1) return "1 — ENP only (client already signed)"
		if (count === 2) return "2 — ENP and 1 witness"
		return `${count} session signers`
	}
	if (count === 2) return "2 — you and the principal"
	return `${count} signers`
}

export function QuoteLineSessionDetails({
	documentType,
	signingMode = "live",
	expectedSessionSignerCount,
	sessionSignerRoles,
	showSigningDetails = true,
}: {
	documentType?: string | null
	signingMode?: SigningMode
	expectedSessionSignerCount?: number
	sessionSignerRoles?: SessionSignerRole[]
	/** False for consultation quotes (no signing/signers). */
	showSigningDetails?: boolean
}) {
	const trimmedDocumentType = documentType?.trim()
	const signerCount = resolveSignerCount(expectedSessionSignerCount, sessionSignerRoles)

	if (!trimmedDocumentType && !showSigningDetails) return null

	return (
		<dl className="text-muted-foreground grid gap-x-3 gap-y-1.5 text-xs sm:grid-cols-[auto_1fr]">
			{trimmedDocumentType ? (
				<>
					<dt className="font-medium">Document type</dt>
					<dd>{trimmedDocumentType}</dd>
				</>
			) : null}
			{showSigningDetails ? (
				<>
					<dt className="font-medium">Signing status</dt>
					<dd>{QUOTE_SIGNING_MODE_LABELS[signingMode]}</dd>
					<dt className="font-medium">Signers</dt>
					<dd>{formatQuoteSignerCountLabel(signerCount, signingMode)}</dd>
				</>
			) : null}
		</dl>
	)
}
