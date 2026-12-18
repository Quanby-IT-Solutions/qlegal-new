"use client"

import * as React from "react"
import { Download01Icon, PrinterIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { VerificationTrailActivity, VerificationTrailPage } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import {
	downloadVerificationTrailCsv,
	fetchVerificationTrail,
	TRAIL_ACTIVITY_OPTIONS,
	verificationTrailPrintHref,
	type VerificationTrailFilters,
} from "../lib/verification-trail-client"
import { QsignVerificationTrailTable } from "./qsign-verification-trail-table"

import "./sc-verification.css"

interface QsignVerificationTrailProps {
	/** `QS-XXXXX-XXXXX` of the sealed document. */
	code: string
	className?: string
}

/**
 * Screen 7b: A sealed document's verification trail for its principal(s) and ENP (SC p.8):
 * scans, email-code steps, view-setting changes and exports, newest first, with activity and
 * date filters. The ENP can export it (CSV or print view) for the SC.
 */
export function QsignVerificationTrail({ code, className }: QsignVerificationTrailProps) {
	const [filters, setFilters] = React.useState<VerificationTrailFilters>({})
	const [page, setPage] = React.useState(1)
	const [data, setData] = React.useState<VerificationTrailPage | null>(null)
	const [loading, setLoading] = React.useState(true)
	const [error, setError] = React.useState<string | null>(null)
	const [exporting, setExporting] = React.useState(false)
	const activityId = React.useId()
	const fromId = React.useId()
	const toId = React.useId()

	React.useEffect(() => {
		let cancelled = false
		setLoading(true)
		setError(null)
		void fetchVerificationTrail(code, filters, page).then(
			result => {
				if (cancelled) return
				setData(result)
				setLoading(false)
			},
			e => {
				if (cancelled) return
				setError(e instanceof Error ? e.message : "We could not load the verification trail.")
				setLoading(false)
			}
		)
		return () => {
			cancelled = true
		}
	}, [code, filters, page])

	function updateFilters(next: VerificationTrailFilters) {
		setFilters(next)
		setPage(1)
	}

	async function handleCsv() {
		setExporting(true)
		try {
			await downloadVerificationTrailCsv(code, filters)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "We could not export the verification trail.")
		} finally {
			setExporting(false)
		}
	}

	const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
	const lastPage = Math.min(pages, 200)

	return (
		<div
			className={cn(
				"sc-verify-root flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#D6DCE8] bg-white text-[#3A3F4B] shadow-[0_1px_2px_rgba(11,42,104,0.06)]",
				className
			)}
		>
			{/* SC Header Band */}
			<div className="bg-[#0B2A68] px-4 py-3.5 text-white sm:px-6">
				<div className="text-xs font-semibold text-white/90 sm:text-sm">
					Verification Trail · <span className="font-mono">{code}</span>
				</div>
			</div>

			<div className="flex flex-col gap-4 p-4 sm:p-6">
				{/* Filters & Export Actions */}
				<div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]">
					<div className="flex flex-col gap-1">
						<Label htmlFor={activityId} className="text-xs font-semibold text-[#3A3F4B]">
							Activity
						</Label>
						<NativeSelect
							id={activityId}
							className="sc-focus-ring min-h-11 rounded-xl border-[#64748B] bg-white text-sm text-[#3A3F4B]"
							value={filters.activity ?? ""}
							onChange={event =>
								updateFilters({
									...filters,
									activity: (event.target.value || undefined) as
										| VerificationTrailActivity
										| undefined,
								})
							}
						>
							<NativeSelectOption value="">All activity</NativeSelectOption>
							{TRAIL_ACTIVITY_OPTIONS.map(option => (
								<NativeSelectOption key={option.value} value={option.value}>
									{option.label}
								</NativeSelectOption>
							))}
						</NativeSelect>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={fromId} className="text-xs font-semibold text-[#3A3F4B]">
							From (PHT)
						</Label>
						<Input
							id={fromId}
							type="date"
							className="sc-focus-ring min-h-11 rounded-xl border-[#64748B] bg-white text-sm text-[#3A3F4B]"
							value={filters.from ?? ""}
							onChange={event =>
								updateFilters({ ...filters, from: event.target.value || undefined })
							}
						/>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={toId} className="text-xs font-semibold text-[#3A3F4B]">
							To (PHT)
						</Label>
						<Input
							id={toId}
							type="date"
							className="sc-focus-ring min-h-11 rounded-xl border-[#64748B] bg-white text-sm text-[#3A3F4B]"
							value={filters.to ?? ""}
							onChange={event =>
								updateFilters({ ...filters, to: event.target.value || undefined })
							}
						/>
					</div>
					{data?.canExport ? (
						<div className="flex flex-col gap-2 sm:flex-row">
							<button
								type="button"
								onClick={() => void handleCsv()}
								disabled={exporting}
								className="sc-focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-4 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
							>
								{exporting ? (
									<Spinner className="size-4" />
								) : (
									<HugeiconsIcon icon={Download01Icon} strokeWidth={2} className="size-4" aria-hidden />
								)}
								Export CSV
							</button>
							<a
								href={verificationTrailPrintHref(code, filters)}
								target="_blank"
								rel="noopener noreferrer"
								className="sc-focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-4 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] sm:w-auto"
							>
								<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} className="size-4" aria-hidden />
								Print / PDF
							</a>
						</div>
					) : null}
				</div>

				{error ? (
					<Alert
						variant="destructive"
						className="rounded-xl border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
					>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				) : loading && !data ? (
					<Skeleton className="h-44 w-full rounded-xl" />
				) : data && data.entries.length ? (
					<QsignVerificationTrailTable
						entries={data.entries}
						className={cn(loading && "opacity-60")}
					/>
				) : (
					<p className="rounded-xl border border-[#D6DCE8] p-4 text-sm text-[#5B6170]">
						No verification activity
						{filters.activity || filters.from || filters.to ? " matches these filters" : " yet"}.
					</p>
				)}

				{data && data.total > data.pageSize ? (
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6170]">
						<span>
							Page {data.page} of {lastPage} · {data.total} entries
						</span>
						<div className="flex gap-2">
							<button
								type="button"
								disabled={page <= 1 || loading}
								onClick={() => setPage(current => Math.max(1, current - 1))}
								className="sc-focus-ring inline-flex min-h-10 items-center justify-center rounded-lg border border-[#D6DCE8] bg-white px-3.5 font-semibold text-[#0B2A68] hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-45"
							>
								Previous
							</button>
							<button
								type="button"
								disabled={page >= lastPage || loading}
								onClick={() => setPage(current => Math.min(lastPage, current + 1))}
								className="sc-focus-ring inline-flex min-h-10 items-center justify-center rounded-lg border border-[#D6DCE8] bg-white px-3.5 font-semibold text-[#0B2A68] hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-45"
							>
								Next
							</button>
						</div>
					</div>
				) : null}

				<p className="text-xs leading-relaxed text-[#5B6170]">
					Verifier emails are shown in full to the principal and notary only. Scans of codes that
					match no document are not tied to any document, so they never appear here.
					{data?.canExport
						? " Exports include the document identifiers, the export time and who exported, and are recorded in this trail."
						: ""}
				</p>
			</div>
		</div>
	)
}
