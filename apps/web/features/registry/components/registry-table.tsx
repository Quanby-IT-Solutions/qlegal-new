"use client"

import * as React from "react"
import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"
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
import { RegistryExpandPanel } from "./registry-expand-panel"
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
	if (!password) {
		return <span className="text-muted-foreground text-xs">—</span>
	}

	return (
		<div className="flex min-w-0 items-center gap-1" onClick={e => e.stopPropagation()}>
			<span className="truncate font-mono text-xs" title={password}>
				{password}
			</span>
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

export function RegistryTable({
	acts,
	runSync,
	emptyMessage,
	enbAccessRequests = [],
	onReviewEnbRequest,
}: RegistryTableProps) {
	const [expandedId, setExpandedId] = React.useState<string | null>(null)
	const [closingId, setClosingId] = React.useState<string | null>(null)
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const [scrollportWidth, setScrollportWidth] = React.useState(0)

	React.useEffect(() => {
		const el = scrollRef.current
		if (!el) return

		const updateWidth = () => setScrollportWidth(el.clientWidth)
		updateWidth()

		const observer = new ResizeObserver(updateWidth)
		observer.observe(el)
		return () => observer.disconnect()
	}, [])

	const toggleExpanded = React.useCallback((id: string) => {
		setExpandedId(current => {
			if (current === id) {
				setClosingId(id)
				return null
			}
			if (current) {
				setClosingId(current)
			} else {
				setClosingId(null)
			}
			return id
		})
	}, [])

	const clearClosingId = React.useCallback((id: string) => {
		setClosingId(current => (current === id ? null : current))
	}, [])

	if (acts.length === 0) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
				{emptyMessage ?? "No registry acts match your filters."}
			</div>
		)
	}

	return (
		<div className="min-w-0 overflow-hidden rounded-lg border">
			<div
				ref={scrollRef}
				className="relative max-w-full min-w-0 overflow-x-auto"
				style={
					scrollportWidth > 0
						? ({ "--registry-scrollport-width": `${scrollportWidth}px` } as React.CSSProperties)
						: undefined
				}
			>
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
							const actAccessRequests =
								act.enbAccessRequests.length > 0
									? act.enbAccessRequests
									: enbAccessRequests.filter(
											r =>
												r.registryActId === act.id ||
												(Boolean(act.documentFileObjectId) &&
													r.documentFileObjectId === act.documentFileObjectId)
										)
							const pendingCtc = actAccessRequests.find(
								r => r.certifiedTrueCopy && r.outcome === "pending"
							)

							const isExpanded = expandedId === act.id
							const isPanelVisible = isExpanded || closingId === act.id

							return (
								<React.Fragment key={act.id}>
									<TableRow
										className={cn("cursor-pointer", isExpanded && "bg-muted/40 hover:bg-muted/40")}
										onClick={() => toggleExpanded(act.id)}
									>
										<TableCell
											id={isTourRow ? tourAnchors.notarialBookRowExpand : undefined}
											className="text-muted-foreground text-xs"
										>
											<motion.span
												animate={{ rotate: isExpanded ? 90 : 0 }}
												transition={{ duration: 0.18, ease: "easeOut" }}
												className="inline-block"
												aria-hidden
											>
												▸
											</motion.span>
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
									{isPanelVisible ? (
										<TableRow className="hover:bg-transparent">
											<TableCell colSpan={14} className="min-w-0 p-0 align-top whitespace-normal">
												<motion.div
													initial={{ height: 0, opacity: 0 }}
													animate={
														isExpanded ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }
													}
													transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
													className={isExpanded ? "overflow-visible" : "overflow-hidden"}
													onAnimationComplete={() => {
														if (!isExpanded && closingId === act.id) {
															clearClosingId(act.id)
														}
													}}
												>
													<div
														className={cn(
															"bg-background sticky left-0 z-10 min-w-[var(--registry-scrollport-width)] border-t shadow-sm",
															scrollportWidth > 0 && "w-[var(--registry-scrollport-width)]"
														)}
													>
														<RegistryExpandPanel
															act={act}
															accessRequests={actAccessRequests}
															onReviewAccessRequest={onReviewEnbRequest}
														/>
													</div>
												</motion.div>
											</TableCell>
										</TableRow>
									) : null}
								</React.Fragment>
							)
						})}
					</TableBody>
				</table>
			</div>
		</div>
	)
}
