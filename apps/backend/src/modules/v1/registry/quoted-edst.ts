import type { RegistryAct } from "@repo/contracts"

import { resolveQuotedEdstAmountPhp } from "./resolve-registry-fee-php"

export type QuoteEdstSource = {
	fileObjectId: string
	appointmentId: string | null
	feePhp: number | null
	edstCount: number | null
	edstAmountPhp: number | null
}

function matchingQuote(
	rows: QuoteEdstSource[],
	fileObjectId: string,
	appointmentId: string | null
): QuoteEdstSource | null {
	const forFile = rows.filter(row => row.fileObjectId === fileObjectId)
	if (appointmentId) {
		const scoped = forFile.find(row => row.appointmentId === appointmentId)
		if (scoped) return scoped
	}
	return forFile[0] ?? null
}

/** eDST on the quote behind a registry row. Only a waived ₱0 book fee still needs it. */
export function edstAmountForRegistryAct(
	act: Pick<RegistryAct, "feePhp" | "documentFileObjectId" | "appointmentId">,
	appointmentDocs: QuoteEdstSource[],
	reviewDocs: QuoteEdstSource[]
): number | null {
	if (act.feePhp !== 0 || !act.documentFileObjectId) return null
	const appointment = matchingQuote(appointmentDocs, act.documentFileObjectId, act.appointmentId)
	const review = matchingQuote(reviewDocs, act.documentFileObjectId, act.appointmentId)
	return resolveQuotedEdstAmountPhp({
		appointmentDocumentFeePhp: appointment?.feePhp,
		appointmentDocumentEdstCount: appointment?.edstCount,
		appointmentDocumentEdstAmountPhp: appointment?.edstAmountPhp,
		reviewDocumentFeePhp: review?.feePhp,
		reviewDocumentEdstCount: review?.edstCount,
		reviewDocumentEdstAmountPhp: review?.edstAmountPhp,
	})
}
