import type * as React from "react"
import { AlertCircleIcon, Audit01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"

/** T-008 design §7: shown above the buttons on mark paid and waive approve/reject. */
export function PostpaidAuditFooterNote() {
	return (
		<p className="text-muted-foreground flex items-center gap-1.5 text-xs">
			<HugeiconsIcon icon={Audit01Icon} strokeWidth={2} className="size-3.5" aria-hidden />
			This action is recorded in the audit log with your name.
		</p>
	)
}

/** `CONFLICT { currentStatus }` from mark paid / waive decisions (T-008 §3.3); null otherwise. */
export function postpaidConflictStatus(error: unknown): string | null {
	const { code, data } = readOrpcErrorInfo(error)
	if (code !== "CONFLICT") return null
	return typeof data?.currentStatus === "string" ? data.currentStatus : "changed"
}

/** Summary box on every post-paid confirm dialog (design §7). */
export function PostpaidDecisionSummary({
	rows,
}: {
	rows: { label: string; value: React.ReactNode }[]
}) {
	return (
		<dl className="bg-muted/40 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg p-3 text-sm">
			{rows.map(row => (
				<div key={row.label} className="contents">
					<dt className="text-muted-foreground">{row.label}</dt>
					<dd className="min-w-0 break-words">{row.value}</dd>
				</div>
			))}
		</dl>
	)
}

export function PostpaidConflictBox({ detail }: { detail: string }) {
	return (
		<div
			role="alert"
			className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
		>
			<p className="flex items-center gap-2 font-medium">
				<HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} aria-hidden />
				Statement changed — refresh and retry.
			</p>
			<p className="mt-0.5 pl-6">{detail}</p>
		</div>
	)
}
