"use client"

import { cn } from "@/core/lib/utils"

import { backdropFailureHeadline, type QsignBackdropFailure } from "../lib/backdrop-failure"

/**
 * The plot view and the signer ceremony show the original pages when the composed preview cannot be built, so
 * the user is not blocked. This says so, with the code to quote, instead of letting the missing
 * notarial frame and certificate page pass for how the document looks.
 */
export function QsignBackdropFailureNotice({
	failure,
	className,
}: {
	failure: QsignBackdropFailure | null
	className?: string
}) {
	if (!failure) return null
	return (
		<div
			role="alert"
			data-testid="qsign-backdrop-failure-notice"
			data-code={failure.code}
			className={cn(
				"shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100",
				className
			)}
		>
			<p className="font-medium">{backdropFailureHeadline(failure)}</p>
			<p className="mt-0.5 text-xs opacity-90">{failure.detail}</p>
			<p className="mt-0.5 text-xs opacity-90">
				The original pages are shown below so you can keep working. The header, the seal card and
				the certificate page, including the notary signature slot, are not in this view.
			</p>
		</div>
	)
}
