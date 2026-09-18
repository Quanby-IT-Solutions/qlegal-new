"use client"

import * as React from "react"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { useIsMobile } from "@/core/hooks/use-mobile"
import { DocumentReviewLayoutToggle } from "@/features/document-review/components/document-review-layout-toggle"
import type { DocumentReviewLayout } from "@/features/document-review/lib/document-review-layout"

import {
	getFindNotarySamples,
	readFindNotaryLayout,
	writeFindNotaryLayout,
	type FindNotaryLayout,
	type FindNotarySample,
} from "../lib/find-notary-sample"
import { FindNotaryCard } from "./find-notary-card"
import { FindNotaryProfileDialog } from "./find-notary-profile-dialog"

export function FindNotaryContent() {
	const isMobile = useIsMobile()
	const [layout, setLayout] = React.useState<FindNotaryLayout>("grid")
	const [notaries] = React.useState(() => getFindNotarySamples())
	const [profileNotary, setProfileNotary] = React.useState<FindNotarySample | null>(null)

	React.useEffect(() => {
		setLayout(readFindNotaryLayout())
	}, [])

	const renderLayout: FindNotaryLayout = isMobile ? "list" : layout

	function handleLayoutChange(next: DocumentReviewLayout) {
		const mapped: FindNotaryLayout = next === "list" ? "list" : "grid"
		setLayout(mapped)
		writeFindNotaryLayout(mapped)
	}

	function handleBook(notary: FindNotarySample) {
		toast.message(`Book with ${notary.displayName}`, {
			description: "Sample only — booking is not connected to the backend yet.",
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
					<p className="text-muted-foreground hidden text-xs sm:block">
						{notaries.length} ENP{notaries.length === 1 ? "" : "s"} · sample data
					</p>
					<div className="hidden sm:block">
						<DocumentReviewLayoutToggle layout={layout} onChange={handleLayoutChange} />
					</div>
				</div>
			</div>

			{notaries.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
					No notaries available right now.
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
							onViewProfile={setProfileNotary}
							onBook={handleBook}
						/>
					))}
				</div>
			)}

			<FindNotaryProfileDialog
				notary={profileNotary}
				open={profileNotary !== null}
				onOpenChange={open => {
					if (!open) setProfileNotary(null)
				}}
				onBook={handleBook}
			/>
		</div>
	)
}
