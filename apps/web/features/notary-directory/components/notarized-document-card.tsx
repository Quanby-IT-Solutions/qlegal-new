"use client"

import { useSignedDocumentsQuery } from "@/features/signed/api/signed.hooks"

import { notarizedDocumentLinkState } from "../lib/notarized-document-link"
import {
	NotarizedDocumentLinkRow,
	NotarizedDocumentPendingRow,
} from "./transaction-documents-section"

/**
 * The completed-transaction shortcut to the sealed notarized document, for the page a
 * client opens from Transactions. Same row and wording the ledger sheet shows: a "View
 * notarized document" link once the sealed file is listed, neutral copy until then.
 * Renders nothing unless `enabled` (the viewer is the client of a completed notarization).
 */
export function NotarizedDocumentCard({
	appointmentId,
	enabled,
}: {
	appointmentId: string
	enabled: boolean
}) {
	const signedQ = useSignedDocumentsQuery(enabled)
	if (!enabled) return null
	const link = notarizedDocumentLinkState({
		replaceOriginals: true,
		appointmentId,
		signedDocuments:
			signedQ.isSuccess && Array.isArray(signedQ.data)
				? (signedQ.data as Array<{ appointmentId: string }>)
				: undefined,
	})
	return (
		<section aria-label="Notarized document">
			{link.kind === "ready" ? (
				<NotarizedDocumentLinkRow href={link.href} />
			) : (
				<NotarizedDocumentPendingRow />
			)}
		</section>
	)
}
