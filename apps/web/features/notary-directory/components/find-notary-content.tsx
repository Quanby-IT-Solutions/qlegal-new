"use client"

import * as React from "react"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { DocumentReviewLayoutToggle } from "@/features/document-review/components/document-review-layout-toggle"
import type { DocumentReviewLayout } from "@/features/document-review/lib/document-review-layout"
import { formatFullDateLabel, formatTimeAmPm } from "@/features/profile/lib/enp-sample-schedule"

import {
	mapDirectoryEntryToFindNotary,
	readFindNotaryLayout,
	writeFindNotaryLayout,
	type FindNotaryLayout,
	type FindNotarySample,
} from "../lib/find-notary-sample"
import { FindNotaryCard } from "./find-notary-card"
import {
	FindNotaryProfileDialog,
	type FindNotaryDialogMode,
	type FindNotarySelectedSlot,
} from "./find-notary-profile-dialog"

export function FindNotaryContent() {
	const isMobile = useIsMobile()
	const [layout, setLayout] = React.useState<FindNotaryLayout>("grid")
	const [dialogNotary, setDialogNotary] = React.useState<FindNotarySample | null>(null)
	const [dialogMode, setDialogMode] = React.useState<FindNotaryDialogMode>("view")
	const directoryQuery = useNotaryDirectoryQuery({})

	React.useEffect(() => {
		setLayout(readFindNotaryLayout())
	}, [])

	const notaries = React.useMemo(
		() => (directoryQuery.data ?? []).map(mapDirectoryEntryToFindNotary),
		[directoryQuery.data]
	)

	const renderLayout: FindNotaryLayout = isMobile ? "list" : layout

	function handleLayoutChange(next: DocumentReviewLayout) {
		const mapped: FindNotaryLayout = next === "list" ? "list" : "grid"
		setLayout(mapped)
		writeFindNotaryLayout(mapped)
	}

	function openViewProfile(notary: FindNotarySample) {
		setDialogMode("view")
		setDialogNotary(notary)
	}

	function openBooking(notary: FindNotarySample) {
		setDialogMode("book")
		setDialogNotary(notary)
	}

	function confirmBook(notary: FindNotarySample, slot: FindNotarySelectedSlot | null) {
		if (!slot) {
			toast.error("Select an available time slot to book.")
			return
		}

		toast.success(`Booked with ${notary.displayName}`, {
			description: `${formatFullDateLabel(slot.date)} · ${formatTimeAmPm(slot.time)} · sample scheduling only — not connected to appointments yet.`,
		})
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div className="space-y-1">
					<h2 className="text-foreground flex items-center gap-2 text-lg font-semibold tracking-tight">
						<HugeiconsIcon
							icon={UserMultiple02Icon}
							strokeWidth={1.75}
							className="text-primary size-5"
							aria-hidden
						/>
						Featured Notaries
					</h2>
					<p className="text-muted-foreground text-sm">
						Top-rated and highly trusted notarial lawyers, ready to assist you.
					</p>
				</div>
				<div className="flex items-center gap-2 self-end">
					{!directoryQuery.isPending && !directoryQuery.isError ? (
						<p className="text-muted-foreground hidden text-xs sm:block">
							{notaries.length} ENP{notaries.length === 1 ? "" : "s"}
						</p>
					) : null}
					<div className="hidden sm:block">
						<DocumentReviewLayoutToggle layout={layout} onChange={handleLayoutChange} />
					</div>
				</div>
			</div>

			{directoryQuery.isPending ? (
				<LoadingState message="Loading registered ENPs..." />
			) : directoryQuery.isError ? (
				<ErrorState
					message="Could not load notaries right now."
					onRetry={() => void directoryQuery.refetch()}
				/>
			) : notaries.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
					No registered notaries are available right now.
				</div>
			) : (
				<div
					className={
						renderLayout === "grid"
							? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
							: "flex flex-col gap-3"
					}
				>
					{notaries.map(notary => (
						<FindNotaryCard
							key={notary.id}
							notary={notary}
							layout={renderLayout}
							onViewProfile={openViewProfile}
							onBook={openBooking}
						/>
					))}
				</div>
			)}

			<FindNotaryProfileDialog
				notary={dialogNotary}
				mode={dialogMode}
				open={dialogNotary !== null}
				onOpenChange={open => {
					if (!open) setDialogNotary(null)
				}}
				onModeChange={setDialogMode}
				onConfirmBook={confirmBook}
			/>
		</div>
	)
}
