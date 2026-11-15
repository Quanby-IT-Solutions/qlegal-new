"use client"

import * as React from "react"
import { PrinterIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerificationTrailExport } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"

import { formatManilaDateTime } from "../lib/format"
import {
	fetchVerificationTrailExport,
	TRAIL_ACTIVITY_OPTIONS,
	type VerificationTrailFilters,
} from "../lib/verification-trail-client"
import { QsignVerificationTrailTable } from "./qsign-verification-trail-table"

function Field({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="grid grid-cols-[12rem_1fr] gap-2 text-sm print:text-xs">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="font-medium break-words">{value}</dd>
		</div>
	)
}

/**
 * Print-friendly verification trail for the ENP to hand to the SC Electronic Notary
 * Services (browser Print → Save as PDF). Loading it records a "print" export.
 */
export function QsignVerificationTrailPrint({
	code,
	filters,
}: {
	code: string
	filters: VerificationTrailFilters
}) {
	const [data, setData] = React.useState<VerificationTrailExport | null>(null)
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		let cancelled = false
		void fetchVerificationTrailExport(code, filters).then(
			result => {
				if (!cancelled) setData(result)
			},
			e => {
				if (!cancelled)
					setError(e instanceof Error ? e.message : "We could not prepare the print view.")
			}
		)
		return () => {
			cancelled = true
		}
		// One logged export per page load.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code])

	if (error) {
		return (
			<Alert variant="destructive" className="mx-auto max-w-xl">
				<AlertDescription>{error}</AlertDescription>
			</Alert>
		)
	}
	if (!data) return <Skeleton className="mx-auto h-96 w-full max-w-5xl rounded-xl" />

	const doc = data.document
	const activity = TRAIL_ACTIVITY_OPTIONS.find(o => o.value === data.filters.activity)?.label
	const filterText =
		[
			activity ?? "All activity",
			data.filters.from ? `from ${data.filters.from}` : null,
			data.filters.to ? `to ${data.filters.to}` : null,
		]
			.filter(Boolean)
			.join(", ") || "All activity"

	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col gap-4 print:max-w-none">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h1 className="text-xl font-semibold">Verification trail</h1>
					<p className="text-muted-foreground text-sm">
						Electronically notarized document · {brand.name}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					onClick={() => window.print()}
					className="print:hidden"
				>
					<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} />
					Print / Save as PDF
				</Button>
			</div>
			<dl className="flex flex-col gap-1 rounded-lg border p-4">
				<Field
					label="Document code"
					value={<span className="font-mono">{doc.verificationCode}</span>}
				/>
				<Field label="Title" value={doc.title} />
				<Field label="ENB entry no." value={doc.enbEntryNumber ?? "—"} />
				<Field
					label="Notarial Registry ID (NRID)"
					value={doc.notarialRegistryId ?? "Pending SC sync"}
				/>
				<Field
					label="Notarial Book status"
					value={
						doc.entryVoided ? (
							<span className="font-semibold text-red-600 print:text-red-700">VOIDED</span>
						) : (
							"Active"
						)
					}
				/>
				<Field label="Exported at" value={formatManilaDateTime(data.exportedAt)} />
				<Field label="Exported by" value={data.exportedBy} />
				<Field label="Filters" value={filterText} />
				<Field
					label="Entries"
					value={`${data.entries.length}${data.truncated ? " (truncated; narrow the dates)" : ""}`}
				/>
			</dl>
			{data.entries.length ? (
				<QsignVerificationTrailTable entries={data.entries} />
			) : (
				<p className="text-muted-foreground rounded-lg border p-4 text-sm">
					No verification activity.
				</p>
			)}
			<p className="text-muted-foreground text-xs">
				Scans of codes that matched no document are not tied to any document and are not included.
				All times are Philippine Standard Time (PHT).
			</p>
		</div>
	)
}
