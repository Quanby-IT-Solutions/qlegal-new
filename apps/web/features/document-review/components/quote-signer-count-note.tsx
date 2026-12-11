import { quoteSignerCountChange, type DocumentSigningDetails } from "@repo/contracts"

/**
 * Client quote view: the ENP changed how many people sign this document. Shown so the
 * client sees the difference before accepting and paying.
 */
export function QuoteSignerCountNote({
	details,
}: {
	details: DocumentSigningDetails | null | undefined
}) {
	const change = quoteSignerCountChange(details)
	if (!change) return null
	const { clientCount, quotedCount } = change
	return (
		<p className="text-xs font-medium text-amber-800 dark:text-amber-300" role="note">
			Signers changed by your notary: you entered {clientCount}{" "}
			{clientCount === 1 ? "signer" : "signers"}, the quote has {quotedCount}.
		</p>
	)
}
