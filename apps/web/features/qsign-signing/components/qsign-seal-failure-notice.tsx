"use client"

import { cn } from "@/core/lib/utils"

import type { QsignSealFailure } from "../lib/seal-failure"

/**
 * Says which file could not be sealed and why, and that the session's other documents are not
 * affected: each document is sealed on its own, so a refusal rolls back only this one.
 */
export function QsignSealFailureNotice({
	failure,
	className,
	onRetry,
	retrying = false,
}: {
	failure: QsignSealFailure | null
	className?: string
	/** ENP only. Runs Complete again after a seal failure that changed nothing. */
	onRetry?: () => void
	retrying?: boolean
}) {
	if (!failure) return null
	const busy = failure.code === "SIGNING_BUSY"
	const sealFailed = failure.code === "SEAL_FAILED"
	// Retryable: shown without a technical code, since there is nothing for the person to quote.
	const retryable = busy || failure.code === "SEAL_TIMEOUT" || sealFailed
	return (
		<div
			role="alert"
			data-testid="qsign-seal-failure-notice"
			data-code={failure.code ?? undefined}
			className={cn(
				"border-destructive/40 bg-destructive/10 text-destructive shrink-0 rounded-md border px-3 py-2 text-sm",
				className
			)}
		>
			<p className="font-medium">
				{busy
					? "Not sealed yet."
					: failure.fileName
						? `“${failure.fileName}” could not be sealed.`
						: "This document could not be sealed."}
			</p>
			<p className="mt-0.5 text-xs">{failure.reason}</p>
			{failure.code && !retryable ? (
				<p className="mt-0.5 text-xs opacity-80">Code: {failure.code}</p>
			) : null}
			{busy ? null : (
				<p className="mt-0.5 text-xs opacity-80">
					Your other documents in this session are not affected.
				</p>
			)}
			{sealFailed ? (
				<p className="mt-0.5 text-xs opacity-80">Nothing was changed. You can try again.</p>
			) : null}
			{sealFailed && failure.incidentId ? (
				<p className="mt-0.5 text-xs opacity-80">Reference {failure.incidentId}</p>
			) : null}
			{sealFailed && onRetry ? (
				<button
					type="button"
					onClick={onRetry}
					disabled={retrying}
					className="border-destructive/40 mt-2 rounded-md border bg-transparent px-2 py-1 text-xs font-medium"
				>
					Try again
				</button>
			) : null}
		</div>
	)
}
