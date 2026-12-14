"use client"

import * as React from "react"
import { Copy01Icon, MoreHorizontalCircle01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	CTC_STAGE_LABELS,
	type SignedDocumentCtcRequest,
	type SignedDocumentCtcReview,
	type SignedDocumentVoidRequest,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Spinner } from "@/core/components/ui/spinner"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { useNotarizedPdfViewCooldown } from "@/features/appointments/lib/use-notarized-pdf-view-cooldown"
import {
	CTC_CERTIFIED_COPY_LABEL,
	ctcCertifiedCopyFilename,
	ctcCertifiedPdfUrl,
} from "@/features/document-review/components/ctc-certified-copy"
import { QsignVerificationTrail } from "@/features/document-verification/qsign/components/qsign-verification-trail"
import { QsignViewSettingControl } from "@/features/document-verification/qsign/components/qsign-view-setting-control"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { env } from "@/env"

import { CtcReviewNote } from "./ctc-review-note"

interface SignedDocumentActionsProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
	/**
	 * DocOnChain sealed-PDF open password. Null for QSign seals (same as ENB Password column).
	 */
	documentPassword?: string | null
	/** Booking clients may request CTC/void and change "Who can view". Invited signers cannot. */
	viewerRelation?: "owner" | "invited_signer"
	/** `QS-XXXXX-XXXXX` when sealed on our own verify page; enables "Who can view". */
	qsignVerificationCode?: string | null
	/** Legacy ENB-access CTC request (read-only; pre-RON-124). */
	ctcRequest: SignedDocumentCtcRequest | null
	/** Latest Certified True Copy request (RON-124 flow). */
	ctcReview?: SignedDocumentCtcReview | null
	/** The record has an ENB entry, so a Certified True Copy can be requested. */
	canRequestCtc?: boolean
	voidRequest: SignedDocumentVoidRequest | null
	canRequestVoid: boolean
	onRequestCertifiedTrueCopy: () => void
	onRequestVoid: () => void
	/** RON-144: owner, ENB record, and no open inspection request on it. */
	canRequestInspection?: boolean
	onRequestInspection?: () => void
	/** RON-145: owner, ENB record, and no open reproduction request on it. */
	canRequestReproduction?: boolean
	onRequestReproduction?: () => void
}

/** DocOnChain open password only; matches ENB Password column / expand panel. */
function DocumentPasswordRow({ password }: { password: string }) {
	return (
		<div
			data-testid="document-password-row"
			className="bg-muted/40 flex min-w-0 max-w-sm items-center gap-2 rounded-md border px-2.5 py-1.5 lg:max-w-xs"
		>
			<div className="min-w-0 flex-1">
				<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
					Document password
				</p>
				<p className="truncate font-mono text-xs" title={password}>
					{password}
				</p>
			</div>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="h-7 shrink-0 gap-1.5 px-2 text-xs"
				aria-label="Copy document password"
				onClick={() => {
					void navigator.clipboard.writeText(password).then(
						() => toast.success("Password copied"),
						() => toast.error("Could not copy password")
					)
				}}
			>
				<HugeiconsIcon icon={Copy01Icon} className="size-3.5" strokeWidth={2} />
				Copy
			</Button>
		</div>
	)
}

export function CtcStatusBadge({ ctc }: { ctc: SignedDocumentCtcRequest }) {
	if (ctc.outcome === "pending") {
		if (!ctc.quoteSentAt) {
			return (
				<Badge
					variant="outline"
					className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] font-medium text-amber-800 dark:text-amber-200"
				>
					CTC · awaiting quote
				</Badge>
			)
		}
		if (!ctc.paymentPaid) {
			return (
				<Badge
					variant="outline"
					className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] font-medium text-amber-800 dark:text-amber-200"
				>
					CTC · payment due
				</Badge>
			)
		}
		return (
			<Badge
				variant="outline"
				className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] font-medium text-amber-800 dark:text-amber-200"
			>
				CTC pending
			</Badge>
		)
	}
	if (ctc.outcome === "granted") {
		if (ctc.paymentRequired && !ctc.paymentPaid) {
			return (
				<Badge
					variant="outline"
					className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] font-medium text-amber-800 dark:text-amber-200"
				>
					CTC approved · payment due
				</Badge>
			)
		}
		return (
			<Badge className="text-[0.625rem] font-medium" title="Certified true copy request approved">
				Request approved
			</Badge>
		)
	}
	return (
		<Badge variant="destructive" className="text-[0.625rem]" title={ctc.refusalReason ?? undefined}>
			CTC refused
		</Badge>
	)
}

/** RON-124: status of the latest Certified True Copy request on this record. */
export function CtcReviewStatusBadge({ review }: { review: SignedDocumentCtcReview }) {
	const label = CTC_STAGE_LABELS[review.stage]
	if (review.stage === "denied") {
		return (
			<Badge variant="destructive" className="text-[0.625rem]" title={review.referenceNo}>
				CTC · {label}
			</Badge>
		)
	}
	if (review.stage === "certified_released") {
		return (
			<Badge className="text-[0.625rem] font-medium" title={review.referenceNo}>
				CTC · {label}
			</Badge>
		)
	}
	return (
		<Badge
			variant="outline"
			className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] font-medium text-amber-800 dark:text-amber-200"
			title={review.referenceNo}
		>
			CTC · {label}
		</Badge>
	)
}

/**
 * RON-237: the released CTC whose certified copy the principal can download: the record's latest
 * release, even while a newer request on it is open or after a later one was denied or cancelled.
 */
export function ctcCertifiedCopyRelease(
	review: SignedDocumentCtcReview | null | undefined
): { reviewRequestId: string; referenceNo: string } | null {
	if (!review) return null
	if (review.latestRelease) return review.latestRelease
	return review.stage === "certified_released"
		? { reviewRequestId: review.reviewRequestId, referenceNo: review.referenceNo }
		: null
}

/**
 * A principal holds one open Certified True Copy request per record. RON-237: once it is
 * released, denied or cancelled, they may request again, without limit.
 */
export function ctcReviewIsOpen(review: SignedDocumentCtcReview | null | undefined): boolean {
	return Boolean(
		review &&
			review.stage !== "denied" &&
			review.stage !== "certified_released" &&
			review.stage !== "cancelled"
	)
}

export function VoidRequestStatusBadge({
	voidRequest,
}: {
	voidRequest: SignedDocumentVoidRequest
}) {
	if (voidRequest.status === "pending") {
		return (
			<Badge
				variant="outline"
				className="border-destructive/40 bg-destructive/5 text-destructive text-[0.625rem] font-medium"
				title={voidRequest.reason}
			>
				Void request pending
			</Badge>
		)
	}
	return (
		<Badge
			variant="outline"
			className="border-destructive/40 bg-destructive/5 text-destructive text-[0.625rem] font-medium"
			title={voidRequest.voidReason ?? voidRequest.reason}
		>
			Voided
		</Badge>
	)
}

function StatusNote({ children }: { children: React.ReactNode }) {
	return (
		<p className="text-muted-foreground max-w-xl text-[0.6875rem] leading-relaxed">{children}</p>
	)
}

export function SignedDocumentActions({
	appointmentId,
	documentFileId,
	documentTitle,
	documentPassword = null,
	viewerRelation = "owner",
	qsignVerificationCode = null,
	ctcRequest,
	ctcReview = null,
	canRequestCtc: recordAllowsCtc = false,
	voidRequest,
	canRequestVoid,
	onRequestCertifiedTrueCopy,
	onRequestVoid,
	canRequestInspection = false,
	onRequestInspection,
	canRequestReproduction = false,
	onRequestReproduction,
}: SignedDocumentActionsProps) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfBase = `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${documentFileId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const docName = documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const [downloading, setDownloading] = React.useState(false)
	const notarizedView = useNotarizedPdfViewCooldown()
	const [viewSettingOpen, setViewSettingOpen] = React.useState(false)
	const [trailOpen, setTrailOpen] = React.useState(false)
	const ctcPending = ctcRequest?.outcome === "pending"
	const quoteReady = Boolean(ctcRequest?.quoteSentAt)
	const paymentDue = Boolean(quoteReady && !ctcRequest?.paymentPaid)
	const awaitingQuote = Boolean(ctcPending && !quoteReady)
	const isOwner = viewerRelation === "owner"
	// RON-237: only an open request blocks a new one; a released (granted), denied or cancelled
	// request on the record never does.
	const ctcOpenReview = isOwner && ctcReviewIsOpen(ctcReview) ? ctcReview : null
	const canRequestCtc = isOwner && recordAllowsCtc && !ctcPending && !ctcOpenReview
	const certifiedCopy = isOwner ? ctcCertifiedCopyRelease(ctcReview) : null
	const isVoided = voidRequest?.status === "voided"
	// RON-201: while the principal's CTC on this record is open, the original stays locked to
	// them (the server refuses it with 403) until the certified copy is released.
	const ctcLocksRecord = isOwner && ctcReviewIsOpen(ctcReview)
	const voidPending = voidRequest?.status === "pending"
	const actionsBusy = notarizedView.pending || downloading

	async function handleViewNotarizedPdf() {
		await notarizedView.runView(() =>
			viewNotarizedPdfFromApiUrl(notarizedViewHref, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		)
	}

	async function handleDownloadNotarizedPdf() {
		setDownloading(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setDownloading(false)
		}
	}

	const statusNotes: React.ReactNode[] = []
	if (voidRequest?.status === "pending") {
		statusNotes.push(
			<StatusNote key="void-pending">Void request sent. Reason: {voidRequest.reason}</StatusNote>
		)
	}
	if (voidRequest?.status === "voided") {
		statusNotes.push(
			<StatusNote key="voided">
				This document was voided
				{voidRequest.voidReason ? `: ${voidRequest.voidReason}` : "."}
			</StatusNote>
		)
	}
	if (ctcReview) {
		// RON-154: every CTC request links to its page; a denial shows its reason and letter.
		statusNotes.push(<CtcReviewNote key="ctc-review" review={ctcReview} />)
	}
	if (ctcLocksRecord) {
		statusNotes.push(
			<StatusNote key="ctc-locked">
				View and download return once your notary certifies and releases your Certified True Copy.
			</StatusNote>
		)
	}
	if (ctcOpenReview && recordAllowsCtc) {
		statusNotes.push(
			<StatusNote key="ctc-one-open">
				You can request another Certified True Copy of this record once request{" "}
				{ctcOpenReview.referenceNo} is released, denied or cancelled.
			</StatusNote>
		)
	}
	if (ctcRequest?.outcome === "granted" && paymentDue) {
		statusNotes.push(
			<StatusNote key="ctc-pay">
				Your notary approved this certified true copy request. Pay the quoted fee to complete it.
			</StatusNote>
		)
	}
	if (ctcRequest?.outcome === "granted" && !paymentDue) {
		statusNotes.push(
			<StatusNote key="ctc-ok">Your notary approved this certified true copy request.</StatusNote>
		)
	}
	if (ctcRequest?.outcome === "pending") {
		statusNotes.push(
			<StatusNote key="ctc-pending">
				{awaitingQuote
					? "Certified true copy request sent. Waiting for your notary to send a fee quote."
					: paymentDue
						? "Your notary sent a fee quote. Pay the e-invoice emailed to you so they can grant the certified true copy."
						: "Payment received. Waiting for your notary to grant the certified true copy."}
			</StatusNote>
		)
	}
	if (ctcRequest?.outcome === "refused" && ctcRequest.refusalReason) {
		statusNotes.push(<StatusNote key="ctc-refused">Reason: {ctcRequest.refusalReason}</StatusNote>)
	}

	const openPassword = documentPassword?.trim() || null

	return (
		<div className="flex w-full flex-col gap-2.5">
			{!ctcLocksRecord && openPassword ? <DocumentPasswordRow password={openPassword} /> : null}
			<div className="absolute top-4 right-4">
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<Button
								type="button"
								variant="outline"
								size="icon"
								className="size-11 shrink-0 rounded-lg"
								aria-label={`Actions for ${documentTitle}`}
							/>
						}
					>
						<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-4" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-56">
						{!isVoided && !ctcLocksRecord ? (
							<>
								<DropdownMenuItem
									title="Sealed notarized PDF from Blockchain"
									disabled={actionsBusy}
									onClick={() => void handleViewNotarizedPdf()}
								>
									{notarizedView.pending ? (
										<>
											<Spinner className="mr-1.5 size-3.5" />
											{notarizedView.onCooldown ? "Pending…" : "Loading PDF…"}
										</>
									) : (
										"View"
									)}
								</DropdownMenuItem>
								<DropdownMenuItem
									title="Sealed notarized PDF from Blockchain"
									disabled={actionsBusy}
									onClick={() => void handleDownloadNotarizedPdf()}
								>
									{downloading ? "Downloading…" : "Download"}
								</DropdownMenuItem>
							</>
						) : null}
						{certifiedCopy ? (
							<DropdownMenuItem
								title="The sealed certified true copy your notary released"
								onClick={() =>
									void downloadNotarizedPdfFromApiUrl(
										ctcCertifiedPdfUrl(certifiedCopy.reviewRequestId, { download: true }),
										ctcCertifiedCopyFilename(certifiedCopy.referenceNo)
									).catch(notifyNotarizedPdfOpenFailure)
								}
							>
								{CTC_CERTIFIED_COPY_LABEL}
							</DropdownMenuItem>
						) : null}
						{canRequestCtc && !isVoided ? (
							<DropdownMenuItem
								onClick={onRequestCertifiedTrueCopy}
								title="Request a copy of this document from your notary"
							>
								Request Certified True Copy
							</DropdownMenuItem>
						) : null}
						{isOwner && canRequestInspection && onRequestInspection && !isVoided ? (
							<DropdownMenuItem
								onClick={onRequestInspection}
								title="Ask your notary to schedule an inspection of this record"
							>
								Request Inspection
							</DropdownMenuItem>
						) : null}
						{isOwner && canRequestReproduction && onRequestReproduction && !isVoided ? (
							<DropdownMenuItem
								onClick={onRequestReproduction}
								title="Ask your notary for a reproduction, copy or verification of this record"
							>
								Request Reproduction
							</DropdownMenuItem>
						) : null}
						<DropdownMenuItem
							render={
								<a href={verifyDocumentPageHref({})} target="_blank" rel="noopener noreferrer" />
							}
						>
							Verify
						</DropdownMenuItem>
						{isOwner && qsignVerificationCode && !isVoided ? (
							<DropdownMenuItem
								onClick={() => setViewSettingOpen(true)}
								title="Choose whether people who scan the QR can open the full document"
							>
								Who can view
							</DropdownMenuItem>
						) : null}
						{qsignVerificationCode ? (
							<DropdownMenuItem
								onClick={() => setTrailOpen(true)}
								title="See who verified or viewed this document"
							>
								Verification trail
							</DropdownMenuItem>
						) : null}
						{isOwner && canRequestVoid && !voidPending && !isVoided ? (
							<DropdownMenuItem
								className="text-destructive hover:bg-destructive/10 hover:text-destructive"
								onClick={onRequestVoid}
								title="Request that your notary void this registry entry"
							>
								Void request
							</DropdownMenuItem>
						) : null}
						{isOwner && recordAllowsCtc && ctcRequest?.outcome === "refused" && !ctcReview ? (
							<DropdownMenuItem className="h-8 px-2 text-xs" onClick={onRequestCertifiedTrueCopy}>
								Submit a new request
							</DropdownMenuItem>
						) : null}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			{statusNotes.length > 0 ? <div className="space-y-1">{statusNotes}</div> : null}

			{qsignVerificationCode ? (
				<Dialog open={viewSettingOpen} onOpenChange={setViewSettingOpen}>
					<DialogContent className="sm:max-w-md">
						<DialogHeader className="text-left">
							<DialogTitle>Who can view this document</DialogTitle>
							<DialogDescription>
								{docName} · <span className="font-mono">{qsignVerificationCode}</span>
							</DialogDescription>
						</DialogHeader>
						{viewSettingOpen ? <QsignViewSettingControl code={qsignVerificationCode} /> : null}
					</DialogContent>
				</Dialog>
			) : null}

			{qsignVerificationCode ? (
				<Dialog open={trailOpen} onOpenChange={setTrailOpen}>
					<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
						<DialogHeader className="text-left">
							<DialogTitle>Verification trail</DialogTitle>
							<DialogDescription>
								{docName} · <span className="font-mono">{qsignVerificationCode}</span>
							</DialogDescription>
						</DialogHeader>
						{trailOpen ? <QsignVerificationTrail code={qsignVerificationCode} /> : null}
					</DialogContent>
				</Dialog>
			) : null}
		</div>
	)
}
