"use client"

import * as React from "react"
import { ArrowRight01Icon, Copy01Icon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnbAccessRequest } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import {
	displayDocNo,
	displayEntryNumber,
	SC_SYNC_LABELS,
	type RegistryAct,
	type SCSyncStatus,
} from "../lib/fixtures"
import { bookNoFromAct } from "../lib/notarial-book-filters"
import { scNotarialActLabel } from "../lib/sc-notarial-act-labels"
import { RegistryActDetailDialog } from "./registry-act-detail-dialog"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"
import { ScSyncButton } from "./sc-sync-button"

interface RegistryTableProps {
	acts: RegistryAct[]
	runSync: (id: string) => Promise<void>
	/** Shown when `acts` is empty (e.g. no rows yet vs filters excluded everything). */
	emptyMessage?: string
	enbAccessRequests?: EnbAccessRequest[]
	onReviewEnbRequest?: (request: EnbAccessRequest) => void
}

const SC_VARIANT: Record<SCSyncStatus, "default" | "secondary" | "destructive" | "outline"> = {
	synced: "default",
	pending: "outline",
	failed: "destructive",
	not_started: "secondary",
}

function RegistryPasswordCell({ password }: { password: string | null }) {
	const [revealed, setRevealed] = React.useState(false)
	if (!password) {
		return <span className="text-muted-foreground text-xs">—</span>
	}

	return (
		<div className="flex min-w-0 items-center gap-1" onClick={e => e.stopPropagation()}>
			<span
				className="truncate font-mono text-xs tracking-wider"
				title={revealed ? password : "Hidden — reveal or copy to use"}
			>
				{revealed ? password : "•".repeat(Math.min(password.length, 12))}
			</span>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground size-6 shrink-0"
				aria-label={revealed ? "Hide document password" : "Show document password"}
				onClick={() => setRevealed(current => !current)}
			>
				<HugeiconsIcon icon={revealed ? ViewOffIcon : ViewIcon} className="size-3" />
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground size-6 shrink-0"
				aria-label="Copy document password"
				onClick={() => {
					void navigator.clipboard.writeText(password)
					toast.success("Password copied")
				}}
			>
				<HugeiconsIcon icon={Copy01Icon} className="size-3" />
			</Button>
		</div>
	)
}

function resolveActAccessRequests(
	act: RegistryAct,
	enbAccessRequests: EnbAccessRequest[]
): EnbAccessRequest[] {
	if (act.enbAccessRequests.length > 0) return act.enbAccessRequests
	return enbAccessRequests.filter(
		r =>
			r.registryActId === act.id ||
			(Boolean(act.documentFileObjectId) && r.documentFileObjectId === act.documentFileObjectId)
	)
}

export function RegistryTable({
	acts,
	runSync,
	emptyMessage,
	enbAccessRequests = [],
	onReviewEnbRequest,
}: RegistryTableProps) {
	const [selectedId, setSelectedId] = React.useState<string | null>(null)

	const selectedAct = React.useMemo(
		() => (selectedId ? (acts.find(a => a.id === selectedId) ?? null) : null),
		[acts, selectedId]
	)
	const selectedAccessRequests = React.useMemo(
		() => (selectedAct ? resolveActAccessRequests(selectedAct, enbAccessRequests) : []),
		[selectedAct, enbAccessRequests]
	)

	if (acts.length === 0) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
				{emptyMessage ?? "No registry acts match your filters."}
			</div>
		)
	}

	return (
		<>
			<div className="min-w-0 overflow-hidden rounded-lg border">
				<div className="relative max-w-full min-w-0 overflow-x-auto">
					<table
						data-slot="table"
						className={cn(
							"w-full min-w-[80rem] table-fixed caption-bottom border-separate border-spacing-0 text-sm"
						)}
					>
						<TableHeader>
							<TableRow>
								<TableHead className="w-8" />
								<TableHead className="w-[4.5rem] text-center">Doc No.</TableHead>
								<TableHead className="w-[4rem] text-center">Page</TableHead>
								<TableHead className="w-[4.5rem] text-center">Book</TableHead>
								<TableHead className="w-[8.5rem]">Entry no.</TableHead>
								<TableHead className="w-[6.5rem]">Date</TableHead>
								<TableHead className="w-[11rem]">Document</TableHead>
								<TableHead className="w-[7.5rem]">Notarial act</TableHead>
								<TableHead className="w-[4.5rem] text-right">Fee</TableHead>
								<TableHead className="w-[6.5rem]">SC Sync</TableHead>
								<TableHead className="w-[9rem]">NRID</TableHead>
								<TableHead className="w-[10rem]">Project UUID</TableHead>
								<TableHead className="w-[7rem]">Password</TableHead>
								<TableHead className="w-[11rem]">Notarized PDF</TableHead>
								<TableHead className="w-[5.5rem]">Sync</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{acts.map((act, index) => {
								const isTourRow = index === 0
								const actAccessRequests = resolveActAccessRequests(act, enbAccessRequests)
								const pendingCtc = actAccessRequests.find(
									r => r.certifiedTrueCopy && r.outcome === "pending"
								)
								const isSelected = selectedId === act.id

								return (
									<TableRow
										key={act.id}
										className={cn("cursor-pointer", isSelected && "bg-muted/40 hover:bg-muted/40")}
										onClick={() => setSelectedId(act.id)}
									>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowExpand : undefined}
											className="text-muted-foreground"
										>
											<span className="sr-only">Open details</span>
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												className="size-3.5"
												strokeWidth={2}
												aria-hidden
											/>
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowDocNo : undefined}
											className="text-center font-mono text-xs font-medium tabular-nums"
										>
											{displayDocNo(act)}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowPage : undefined}
											className="text-center font-mono text-xs tabular-nums"
										>
											{act.pageNo?.trim() || "—"}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowBook : undefined}
											className="text-center font-mono text-xs tabular-nums"
										>
											{bookNoFromAct(act) ?? "—"}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowEntry : undefined}
											className="font-mono text-xs"
										>
											<span className="block truncate" title={displayEntryNumber(act)}>
												{displayEntryNumber(act)}
											</span>
											{act.completionStatus === "incomplete" ? (
												<Badge variant="outline" className="mt-1 text-[9px]">
													Incomplete
												</Badge>
											) : null}
											{act.signingMode === "pre_signed" ? (
												<Badge variant="secondary" className="mt-1 text-[9px]">
													Pre-signed
												</Badge>
											) : null}
											{pendingCtc ? (
												<Badge variant="secondary" className="mt-1 text-[9px]">
													CTC pending
												</Badge>
											) : null}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowDate : undefined}
											className="text-xs"
										>
											{act.date}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowDocument : undefined}
											className="truncate text-xs"
											title={act.documentTitle}
										>
											{act.documentTitle}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowAct : undefined}
											className="truncate text-xs"
											title={scNotarialActLabel(act.actType)}
										>
											{scNotarialActLabel(act.actType)}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowFee : undefined}
											className="text-right text-xs tabular-nums"
										>
											₱{act.fee.toLocaleString()}
										</TableCell>
										<TableCell id={isTourRow ? tourAnchors.notarialBookRowScSync : undefined}>
											<Badge variant={SC_VARIANT[act.scSync]} className="text-[10px]">
												{SC_SYNC_LABELS[act.scSync]}
											</Badge>
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowNrid : undefined}
											className="truncate text-xs"
											title={act.nrid}
										>
											{act.nrid}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowProjectUuid : undefined}
											className="truncate font-mono text-xs"
											title={act.projectUuid ?? undefined}
										>
											{act.projectUuid ?? "—"}
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowPassword : undefined}
											className="align-top whitespace-normal"
										>
											<RegistryPasswordCell password={act.documentPassword} />
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowNotarizedPdf : undefined}
											onClick={e => e.stopPropagation()}
											className="align-top whitespace-normal"
										>
											<RegistryNotarizedPdfCell act={act} />
										</TableCell>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowSync : undefined}
											onClick={e => e.stopPropagation()}
											className="whitespace-normal"
										>
											<ScSyncButton act={act} runSync={runSync} />
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</table>
				</div>
			</div>

			<RegistryActDetailDialog
				act={selectedAct}
				open={selectedAct !== null}
				onOpenChange={open => {
					if (!open) setSelectedId(null)
				}}
				accessRequests={selectedAccessRequests}
				onReviewAccessRequest={onReviewEnbRequest}
			/>
		</>
	)
}
