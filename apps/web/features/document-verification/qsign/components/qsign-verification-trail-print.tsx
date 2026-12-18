"use client"

import * as React from "react"
import { PrinterIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerificationTrailExport } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Skeleton } from "@/core/components/ui/skeleton"

import { formatManilaDateTime } from "../lib/format"
import {
	fetchVerificationTrailExport,
	TRAIL_ACTIVITY_OPTIONS,
	type VerificationTrailFilters,
} from "../lib/verification-trail-client"
import { QsignVerificationTrailTable } from "./qsign-verification-trail-table"

import "./sc-verification.css"

function Field({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="grid grid-cols-1 gap-0.5 border-b border-[#E7EBF2] py-2 text-sm last:border-b-0 sm:grid-cols-[13rem_1fr] sm:gap-3 print:grid-cols-[12rem_1fr] print:py-1.5 print:text-xs">
			<dt className="font-medium text-[#5B6170]">{label}</dt>
			<dd className="font-semibold break-words text-[#0B2A68]">{value}</dd>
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
			<Alert
				variant="destructive"
				className="mx-auto max-w-xl rounded-xl border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
			>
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
		<div className="sc-verify-root mx-auto flex w-full max-w-[1040px] flex-col gap-4 print:max-w-none">
			<div className="overflow-hidden rounded-2xl border border-[#D6DCE8] bg-white shadow-[0_1px_2px_rgba(11,42,104,0.06)] print:rounded-none print:border-0 print:shadow-none">
				<div className="flex flex-wrap items-center justify-between gap-3 bg-[#0B2A68] px-5 py-4 text-white print:border-b-[3px] print:border-[#0B2A68] print:bg-white print:px-0 print:py-2 print:text-[#0B2A68]">
					<div>
						<div className="text-xs font-semibold opacity-90 sm:text-sm">
							Verification Trail · <span className="font-mono">{doc.verificationCode}</span>
						</div>
						<h1 className="text-lg font-extrabold sm:text-xl">{doc.title}</h1>
						<p className="text-xs opacity-85">Electronically notarized document · {brand.name}</p>
					</div>
					<button
						type="button"
						onClick={() => window.print()}
						className="sc-focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-white bg-white px-4 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] print:hidden"
					>
						<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} className="size-4" aria-hidden />
						Print / Save as PDF
					</button>
				</div>

				<div className="flex flex-col gap-4 p-4 sm:p-6 print:px-0 print:py-4">
					<dl className="rounded-xl border border-[#D6DCE8] px-4 py-1 print:rounded-none">
						<Field
							label="Document code"
							value={<span className="font-mono">{doc.verificationCode}</span>}
						/>
						<Field label="Title" value={doc.title} />
						<Field label="ENB entry no." value={doc.enbEntryNumber ?? "—"} />
						<Field
							label="Notarial Registry ID (NRID)"
							value={
								doc.notarialRegistryId ? (
									doc.notarialRegistryId
								) : (
									<span className="text-[#8A5A00]">Pending SC sync</span>
								)
							}
						/>
						<Field
							label="Notarial Book status"
							value={
								doc.entryVoided ? (
									<span className="font-bold text-[#B3141A]">VOIDED</span>
								) : (
									<span className="font-bold text-[#1B7A3A]">Active</span>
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
						<p className="rounded-xl border border-[#D6DCE8] p-4 text-sm text-[#5B6170]">
							No verification activity.
						</p>
					)}

					<p className="text-xs leading-relaxed text-[#5B6170]">
						Scans of codes that matched no document are not tied to any document and are not
						included. All times are Philippine Standard Time (PHT).
					</p>
				</div>
			</div>
		</div>
	)
}
