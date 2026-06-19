"use client"

import * as React from "react"
import Link from "next/link"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

import type { DocumentReviewRequest } from "../api/document-review.hooks"
import {
	formatBytes,
	formatSlotIso,
	notarizationLabel,
	reviewStatusLabel,
	REVIEW_STATUS_VARIANT,
	sessionModeLabel,
} from "../lib/constants"
import { downloadReviewFile, openReviewFile } from "../lib/review-file-actions"

interface DocumentReviewCardProps {
	request: DocumentReviewRequest
	isEnp: boolean
	onCancel?: (id: string) => void
	cancelPending?: boolean
	onReviewQuote?: (request: DocumentReviewRequest) => void
	onSendQuote?: (request: DocumentReviewRequest) => void
	onReject?: (request: DocumentReviewRequest) => void
}

function formatTimestamp(iso: string | Date): string {
	const d = typeof iso === "string" ? new Date(iso) : iso
	if (Number.isNaN(d.getTime())) return ""
	return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function hasQuotedFees(request: DocumentReviewRequest): boolean {
	return request.files.some(f => typeof f.feePhp === "number" && f.feePhp > 0)
}

function ReviewCallout({
	children,
	className,
}: {
	children: React.ReactNode
	className?: string
}) {
	return (
		<div
			className={cn(
				"rounded-lg border px-3 py-2.5 text-xs leading-relaxed",
				className
			)}
		>
			{children}
		</div>
	)
}

export function DocumentReviewCard({
	request: r,
	isEnp,
	onCancel,
	cancelPending,
	onReviewQuote,
	onSendQuote,
	onReject,
}: DocumentReviewCardProps) {
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)

	const isQuoted =
		r.status === "quote_sent" || (r.status === "approved" && hasQuotedFees(r))
	const quotedTotal =
		typeof r.quoteTotalPhp === "number" && r.quoteTotalPhp > 0 ? r.quoteTotalPhp : null
	const partyLine = isEnp ? `From ${r.clientName}` : `To ${r.enpName}`

	async function viewFile(fileObjectId: string) {
		setFileBusy({ id: fileObjectId, action: "view" })
		try {
			await openReviewFile(fileObjectId)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open document")
		} finally {
			setFileBusy(null)
		}
	}

	async function downloadFile(fileObjectId: string, name: string | null) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, name ?? "document.pdf")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	return (
		<Card size="sm" className="w-full">
			<CardContent className="flex flex-col gap-3">
				<div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0 flex-1 space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<h3 className="text-sm font-semibold wrap-break-word">{r.title}</h3>
							<Badge variant={REVIEW_STATUS_VARIANT[r.status]} className="text-[10px]">
								{reviewStatusLabel(r.status, r.approvedPath)}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs leading-snug">
							{partyLine} · {formatTimestamp(r.createdAt)} · {sessionModeLabel(r.sessionMode)}
							{quotedTotal !== null && (
								<>
									{" · "}
									<span className="text-foreground font-medium">
										₱{quotedTotal.toLocaleString("en-PH")}
										{r.status === "approved" ? " accepted" : " quoted"}
									</span>
								</>
							)}
						</p>
					</div>

					<div className="flex shrink-0 flex-wrap items-center gap-2">
						{!isEnp && r.status === "pending" && onCancel && (
							<Button
								size="sm"
								variant="outline"
								onClick={() => onCancel(r.id)}
								disabled={cancelPending}
							>
								Cancel
							</Button>
						)}
						{!isEnp && r.status === "quote_sent" && onReviewQuote && (
							<Button size="sm" onClick={() => onReviewQuote(r)}>
								Review quote
							</Button>
						)}
						{!isEnp && r.status === "quote_sent" && onCancel && (
							<Button
								size="sm"
								variant="outline"
								onClick={() => onCancel(r.id)}
								disabled={cancelPending}
							>
								Cancel
							</Button>
						)}
						{isEnp && r.status === "pending" && (
							<>
								<Button size="sm" variant="outline" onClick={() => onReject?.(r)}>
									Reject
								</Button>
								<Button size="sm" onClick={() => onSendQuote?.(r)}>
									Send quote
								</Button>
							</>
						)}
						{r.status === "approved" &&
							r.approvedPath === "meeting" &&
							r.approvedAppointmentId && (
								<Link
									href={`/appointments/${r.approvedAppointmentId}/lobby`}
									className={buttonVariants({ size: "sm" })}
								>
									Open lobby
								</Link>
							)}
					</div>
				</div>

				{r.status === "quote_sent" && (
					<ReviewCallout className="border-border bg-muted/30">
						<p className="font-medium">
							{isEnp ? "Awaiting client acceptance" : "Quote ready for your review"}
						</p>
						<p className="text-muted-foreground mt-0.5">
							{r.sessionMode === "remote"
								? r.quoteScheduledAt
									? `Proposed meeting ${formatSlotIso(r.quoteScheduledAt)}`
									: "Meeting time to be coordinated after acceptance"
								: r.quoteScheduledAt
									? `Proposed visit ${formatSlotIso(r.quoteScheduledAt)}`
									: "Visit time to be coordinated after acceptance"}
						</p>
						{r.quoteNotes ? (
							<p className="text-muted-foreground mt-1.5 whitespace-pre-wrap">{r.quoteNotes}</p>
						) : null}
					</ReviewCallout>
				)}

				{r.status === "approved" && r.approvedPath === "meeting" && r.approvedAppointmentId && (
					<ReviewCallout className="border-primary/20 bg-primary/5">
						<p className="font-medium">
							{isEnp ? "REN meeting scheduled" : "Your REN meeting is scheduled"}
						</p>
						<p className="text-muted-foreground mt-0.5">
							{r.quoteScheduledAt
								? formatSlotIso(r.quoteScheduledAt)
								: "Check Appointments for the session time"}
						</p>
					</ReviewCallout>
				)}

				{r.status === "rejected" && r.rejectionReason && (
					<ReviewCallout className="border-destructive/30 bg-destructive/5 text-destructive">
						<p className="font-medium">Rejected</p>
						<p className="mt-0.5">{r.rejectionReason}</p>
					</ReviewCallout>
				)}

				{r.status === "declined" && r.declineReason && (
					<ReviewCallout className="border-destructive/30 bg-destructive/5 text-destructive">
						<p className="font-medium">Quote declined</p>
						<p className="mt-0.5">{r.declineReason}</p>
					</ReviewCallout>
				)}

				{r.status === "approved" && r.approvedPath === "quicksign" && (
					<ReviewCallout className="border-primary/20 bg-primary/5">
						<p className="font-medium">
							{isEnp ? "IEN quote accepted — QuickSign ready" : "Approved for in-person notarization"}
						</p>
						<p className="text-muted-foreground mt-0.5">
							{isEnp
								? "Open QuickSign when the client is with you at the office."
								: "Visit your notary at the agreed time. They will complete signing in QuickSign."}
						</p>
						{isEnp ? (
							<p className="mt-1.5">
								QuickSign queue
								{r.quicksignQueue
									? ` — document ${r.quicksignQueue.currentIndex} of ${r.quicksignQueue.totalDocuments}`
									: ""}
								.{" "}
								<Link className="font-medium underline underline-offset-2" href="/quicksign">
									Continue in QuickSign
								</Link>
							</p>
						) : null}
					</ReviewCallout>
				)}

				{r.proposedSlots.length > 0 && r.status === "pending" && (
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="text-muted-foreground text-xs">Preferred times:</span>
						{r.proposedSlots.map(s => (
							<Badge key={s} variant="secondary" className="text-[10px] font-normal">
								{formatSlotIso(s)}
							</Badge>
						))}
					</div>
				)}

				{r.files.length > 0 && (
					<ul className="divide-border divide-y overflow-hidden rounded-lg border">
						{r.files.map(f => {
							const isViewBusy = fileBusy?.id === f.fileObjectId && fileBusy.action === "view"
							const isDownloadBusy =
								fileBusy?.id === f.fileObjectId && fileBusy.action === "download"
							const anyBusy = fileBusy !== null
							const showQuote = isQuoted && typeof f.feePhp === "number" && f.feePhp > 0
							return (
								<li
									key={f.fileObjectId}
									className="flex items-center gap-3 px-3 py-2.5 text-xs"
								>
									<div className="min-w-0 flex-1">
										<p className="truncate font-medium">{f.displayName ?? "Document"}</p>
										<div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
											<span>{formatBytes(f.sizeBytes)}</span>
											{showQuote && f.notarizationType && (
												<>
													<span aria-hidden>·</span>
													<Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
														{notarizationLabel(f.notarizationType)}
													</Badge>
													<span aria-hidden>·</span>
													<span className="text-foreground font-medium">
														₱{f.feePhp!.toLocaleString("en-PH")}
													</span>
												</>
											)}
										</div>
									</div>
									<div className="flex shrink-0 items-center gap-0.5">
										<Button
											type="button"
											size="icon-sm"
											variant="ghost"
											onClick={() => void viewFile(f.fileObjectId)}
											disabled={anyBusy}
											aria-label={`View ${f.displayName ?? "document"}`}
											title="View"
										>
											<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" strokeWidth={2} />
										</Button>
										<Button
											type="button"
											size="icon-sm"
											variant="ghost"
											onClick={() => void downloadFile(f.fileObjectId, f.displayName)}
											disabled={anyBusy}
											aria-label={`Download ${f.displayName ?? "document"}`}
											title="Download"
										>
											<HugeiconsIcon
												icon={Download04FreeIcons}
												className="size-3.5"
												strokeWidth={2}
											/>
										</Button>
										<span className="sr-only">
											{isViewBusy ? "Opening…" : isDownloadBusy ? "Saving…" : ""}
										</span>
									</div>
								</li>
							)
						})}
					</ul>
				)}

				{r.note ? (
					<p className="text-muted-foreground text-xs leading-relaxed">
						<span className="text-foreground/80 font-medium">
							{isEnp ? "Client note: " : "Your note: "}
						</span>
						<span className="whitespace-pre-wrap">{r.note}</span>
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
