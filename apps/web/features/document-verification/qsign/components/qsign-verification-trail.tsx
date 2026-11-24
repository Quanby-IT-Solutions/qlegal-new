"use client"

import * as React from "react"
import { Download01Icon, PrinterIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { VerificationTrailActivity, VerificationTrailPage } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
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

interface QsignVerificationTrailProps {
	/** `QS-XXXXX-XXXXX` of the sealed document. */
	code: string
	className?: string
}

/**
 * A sealed document's verification trail for its principal(s) and ENP (SC QR Verification
 * V3): scans, email-code steps, view-setting changes and exports, newest first, with
 * activity and date filters. The ENP can export it (CSV or print view) for the SC.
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
		<div className={cn("flex min-w-0 flex-col gap-3", className)}>
			<div className="flex flex-wrap items-end gap-3">
				<div className="flex flex-col gap-1">
					<Label htmlFor={activityId} className="text-xs">
						Activity
					</Label>
					<NativeSelect
						id={activityId}
						size="sm"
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
					<Label htmlFor={fromId} className="text-xs">
						From (PHT)
					</Label>
					<Input
						id={fromId}
						type="date"
						className="h-7 w-36 text-xs"
						value={filters.from ?? ""}
						onChange={event => updateFilters({ ...filters, from: event.target.value || undefined })}
					/>
				</div>
				<div className="flex flex-col gap-1">
					<Label htmlFor={toId} className="text-xs">
						To (PHT)
					</Label>
					<Input
						id={toId}
						type="date"
						className="h-7 w-36 text-xs"
						value={filters.to ?? ""}
						onChange={event => updateFilters({ ...filters, to: event.target.value || undefined })}
					/>
				</div>
				{data?.canExport ? (
					<div className="ml-auto flex flex-wrap gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={() => void handleCsv()}
							disabled={exporting}
						>
							{exporting ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />}
							Export CSV
						</Button>
						<a
							href={verificationTrailPrintHref(code, filters)}
							target="_blank"
							rel="noopener noreferrer"
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} />
							Print / PDF
						</a>
					</div>
				) : null}
			</div>

			{error ? (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : loading && !data ? (
				<Skeleton className="h-40 w-full rounded-lg" />
			) : data && data.entries.length ? (
				<QsignVerificationTrailTable
					entries={data.entries}
					className={cn(loading && "opacity-60")}
				/>
			) : (
				<p className="text-muted-foreground rounded-lg border p-4 text-sm">
					No verification activity
					{filters.activity || filters.from || filters.to ? " matches these filters" : " yet"}.
				</p>
			)}

			{data && data.total > data.pageSize ? (
				<div className="flex items-center justify-between gap-2 text-xs">
					<span className="text-muted-foreground">
						Page {data.page} of {lastPage} · {data.total} entries
					</span>
					<div className="flex gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page <= 1 || loading}
							onClick={() => setPage(current => Math.max(1, current - 1))}
						>
							Previous
						</Button>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page >= lastPage || loading}
							onClick={() => setPage(current => Math.min(lastPage, current + 1))}
						>
							Next
						</Button>
					</div>
				</div>
			) : null}

			<p className="text-muted-foreground text-xs">
				Verifier emails are shown in full to the principal and notary only. Scans of codes that
				match no document are not tied to any document, so they never appear here.
				{data?.canExport
					? " Exports include the document identifiers, the export time and who exported, and are recorded in this trail."
					: ""}
			</p>
		</div>
	)
}
