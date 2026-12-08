"use client"

import * as React from "react"
import {
	BubbleChatIcon,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	Copy01Icon,
	Download04Icon,
	EyeIcon,
	IdIcon,
	InformationCircleIcon,
	RepeatIcon,
	SearchAddIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	documentNotarizationModeLabel,
	EXTERNAL_PAYMENT_METHOD_LABELS,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/core/components/ui/sheet"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useBookingQuotePaymentStatusQuery,
	useConfirmExternalQuotePaymentMutation,
	useRejectExternalQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { ExternalPaymentProofDialog } from "@/features/appointments/components/external-payment-proof-dialog"
import { QuotePaymentDeadlineControl } from "@/features/appointments/components/quote-payment-deadline-control"
import { fetchQuotePaymentProof } from "@/features/appointments/lib/export-session-charges"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"

import { formatBytes } from "../../lib/constants"
import { downloadReviewFile } from "../../lib/review-file-actions"
import type { UploadedDocument } from "../documents-upload-step"
import { ReplaceReviewFileVersionButton } from "../replace-review-file-version-button"
import { SigningPartyStatusList } from "../signing-party-status-list"
import { UploadedDocumentsSheet } from "../uploaded-documents-sheet"

/*
 * Mobile (< md) ENP view of an upload whose quote was sent: status card, Direct payment,
 * signing parties, session details, client ID and contact details, with the documents in
 * the shared bottom sheet and the actions in a pinned footer. Desktop never renders this.
 */

/** Pinned footer buttons: 48px, 12px radius, 16px text (never a pill). */
export const ENP_QUOTE_FOOTER_BUTTON =
	"pointer-events-auto h-12 w-full rounded-xl text-base font-semibold shadow-[0_2px_8px_rgb(0_0_0/0.14)]"
/** The outlined destructive look of the pinned Cancel quote button. */
export const ENP_QUOTE_CANCEL_BUTTON =
	"bg-card text-destructive hover:text-destructive border-destructive/55 dark:bg-card dark:border-rose-400/55 dark:text-rose-300"
const SHEET_FOOTER_BUTTON = "h-12 w-full rounded-xl text-base font-semibold"
const REJECT_REASON_MAX = 500

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatSubmittedAt(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
}

function amountDuePhp(status: BookingQuotePaymentStatus): number {
	return typeof status.amountDuePhp === "number" ? status.amountDuePhp : (status.totalFeePhp ?? 0)
}

async function copyValue(value: string, label: string) {
	try {
		await navigator.clipboard.writeText(value)
		toast.success(`${label} copied`)
	} catch {
		toast.error(`Could not copy ${label.toLowerCase()}`)
	}
}

function MobileCard({
	label,
	className,
	children,
}: {
	label: string
	className?: string
	children: React.ReactNode
}) {
	return (
		<section
			aria-label={label}
			className={cn("bg-card text-card-foreground rounded-2xl border p-3.5 shadow-xs", className)}
		>
			{children}
		</section>
	)
}

function CardHeading({ children }: { children: React.ReactNode }) {
	return <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>
}

function StatusChip({ tone, children }: { tone?: "success"; children: React.ReactNode }) {
	return (
		<span
			className={cn(
				"border-border bg-secondary text-muted-foreground inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-semibold",
				tone === "success" &&
					"border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
			)}
		>
			{children}
		</span>
	)
}

function DetailRow({
	label,
	value,
	copyLabel,
}: {
	label: string
	value: React.ReactNode
	/** Adds a copy button for `value` (a string) with this name. */
	copyLabel?: string
}) {
	return (
		<div className="flex min-h-[42px] items-center justify-between gap-3 border-t text-sm">
			<dt className="text-muted-foreground text-[13.5px]">{label}</dt>
			<dd className="flex min-w-0 items-center gap-1.5 text-right font-semibold break-all tabular-nums">
				{value}
				{copyLabel && typeof value === "string" ? (
					<button
						type="button"
						aria-label={`Copy ${copyLabel.toLowerCase()}`}
						onClick={() => void copyValue(value, copyLabel)}
						className="text-primary focus-visible:ring-ring -mr-2 inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] outline-none focus-visible:ring-2"
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-[18px]" aria-hidden />
					</button>
				) : null}
			</dd>
		</div>
	)
}

/** Top card: the code, status chip, client and the one status line (replaces the WAITING callout). */
export function EnpQuoteSentStatusCard({
	code,
	statusLabel,
	clientName,
	proofSubmitted,
}: {
	code: string
	statusLabel: string
	clientName: string
	proofSubmitted: boolean
}) {
	return (
		<MobileCard label="Request status">
			<div className="flex items-start justify-between gap-2">
				<p className="min-w-0 text-xl leading-tight font-bold tracking-[-0.02em] break-words">
					{code}
				</p>
				<Badge
					variant="secondary"
					className="border-border h-7 shrink-0 px-3 text-[12.5px] font-semibold"
				>
					{statusLabel}
				</Badge>
			</div>
			<p className="text-muted-foreground mt-1 text-[13.5px]">
				Client · <span className="text-foreground font-semibold">{clientName}</span>
			</p>
			<div
				role="status"
				data-tone={proofSubmitted ? "success" : "waiting"}
				className={cn(
					"mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm leading-[1.35] font-semibold",
					proofSubmitted
						? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
						: "border-primary/25 bg-primary/8"
				)}
			>
				<HugeiconsIcon
					icon={proofSubmitted ? CheckmarkCircle02Icon : Clock01Icon}
					className={cn(
						"mt-px size-5 shrink-0",
						proofSubmitted ? "text-emerald-600 dark:text-emerald-300" : "text-primary"
					)}
					aria-hidden
				/>
				<span>
					{proofSubmitted
						? "Client submitted proof of payment."
						: "Waiting for the client to review and pay your quote."}
				</span>
			</div>
		</MobileCard>
	)
}

/** Keeps the shared payment-status query fresh while the ENP watches for the client's proof. */
function usePaymentStatus(appointmentId: string) {
	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, { pollWhileUnpaid: false })
	const { refetch } = statusQ
	React.useEffect(() => {
		return subscribeQlegalEvent("appointments:payment-updated", event => {
			if (event.appointmentId === appointmentId) void refetch()
		})
	}, [appointmentId, refetch])
	return statusQ.data as BookingQuotePaymentStatus | undefined
}

/**
 * Direct payment card: where the client pays and, once sent, the proof's reference and
 * time. View proof / Confirm / Reject live in the footer and the proof sheet.
 */
export function EnpDirectPaymentCard({ appointmentId }: { appointmentId: string }) {
	const status = usePaymentStatus(appointmentId)
	const summary = status?.externalPayment
	if (!status || !summary || status.paid) return null
	const submitted = summary.proofStatus === "submitted"
	const submittedAt = formatSubmittedAt(summary.proofSubmittedAt)
	const { details } = summary
	const numberLabel = details.method === "bank_transfer" ? "Account number" : "Mobile number"
	const amount = amountDuePhp(status)
	return (
		<MobileCard label="Direct payment" className="space-y-3.5">
			<div className="flex items-center justify-between gap-2">
				<CardHeading>Direct payment</CardHeading>
				{submitted ? (
					<StatusChip tone="success">
						<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5" aria-hidden />
						Proof submitted
					</StatusChip>
				) : (
					<StatusChip>
						{summary.proofStatus === "rejected" ? "Waiting for new proof" : "Waiting for payment"}
					</StatusChip>
				)}
			</div>
			{amount > 0 ? (
				<div className="flex items-end justify-between gap-3">
					<p className="text-muted-foreground pb-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase">
						Amount to receive
					</p>
					<p className="text-[30px] leading-[1.15] font-bold tracking-[-0.02em] tabular-nums">
						{formatPhp(amount)}
					</p>
				</div>
			) : null}
			<dl className="flex flex-col">
				<DetailRow label="Pay via" value={EXTERNAL_PAYMENT_METHOD_LABELS[details.method]} />
				{details.method === "bank_transfer" && details.bankName ? (
					<DetailRow label="Bank" value={details.bankName} />
				) : null}
				<DetailRow label="Account name" value={details.accountName} />
				<DetailRow label={numberLabel} value={details.accountNumber} copyLabel={numberLabel} />
				{submitted && summary.referenceNo ? (
					<DetailRow label="Reference no." value={summary.referenceNo} />
				) : null}
				{submitted && submittedAt ? <DetailRow label="Submitted" value={submittedAt} /> : null}
			</dl>
			{submitted ? null : (
				<p className="text-muted-foreground text-[12.5px] leading-[1.45]">
					{summary.proofStatus === "rejected"
						? "You rejected the last proof. The client can upload a new one."
						: "The client hasn't uploaded proof of payment yet."}
				</p>
			)}
		</MobileCard>
	)
}

/** One card per document with signing parties; the notarization mode is a chip in the header. */
export function EnpSigningPartiesCards({
	request,
	fallbackModeLabel,
}: {
	request: DocumentReviewRequest
	fallbackModeLabel: string | null
}) {
	const files = request.files.filter(
		file => !file.removedReason?.trim() && (file.clientSigningDetails?.parties.length ?? 0) > 0
	)
	return (
		<>
			{files.map(file => {
				const heading = files.length > 1 ? (file.displayName ?? "Document") : "Signing parties"
				const modeLabel =
					documentNotarizationModeLabel(file.clientSigningDetails?.notarizationMode) ??
					fallbackModeLabel
				return (
					<MobileCard key={file.fileObjectId} label={heading} className="space-y-3">
						<div className="flex items-center justify-between gap-2">
							<CardHeading>{heading}</CardHeading>
							{modeLabel ? (
								<span
									title="Notarization mode"
									className="bg-secondary text-secondary-foreground border-border inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-[11.5px] font-semibold"
								>
									{modeLabel}
								</span>
							) : null}
						</div>
						<SigningPartyStatusList
							layout="rows"
							heading={null}
							hideModeLine
							parties={file.clientSigningDetails?.parties ?? []}
							notarizationMode={file.clientSigningDetails?.notarizationMode}
							signingMode={
								file.clientSigningMode ?? file.signingMode ?? request.signingMode ?? "live"
							}
						/>
					</MobileCard>
				)
			})}
		</>
	)
}

function Fact({
	label,
	value,
	wide = false,
	children,
}: {
	label: string
	value: React.ReactNode
	wide?: boolean
	children?: React.ReactNode
}) {
	return (
		<div className={cn("min-w-0 space-y-1", wide && "col-span-2")}>
			<p className="text-muted-foreground text-[11px] font-semibold tracking-[0.04em] uppercase">
				{label}
			</p>
			<p className="text-[15px] font-semibold break-words whitespace-pre-wrap">{value}</p>
			{children}
		</div>
	)
}

/** Requested time, quote, recording (and address / duration when set). No documents row. */
export function EnpSessionDetailsCard({
	requestedLabel,
	quoteLabel,
	recordingLabel,
	meetingAddress,
	durationLabel,
	children,
}: {
	requestedLabel: string | null
	quoteLabel: string | null
	recordingLabel: string | null
	meetingAddress?: string | null
	durationLabel?: string | null
	children?: React.ReactNode
}) {
	return (
		<MobileCard label="Session details" className="space-y-3.5">
			<CardHeading>Session details</CardHeading>
			<div className="grid grid-cols-[1.4fr_1fr] gap-x-3 gap-y-3.5">
				{requestedLabel ? <Fact label="Client requested" value={requestedLabel} /> : null}
				{quoteLabel ? <Fact label="Quote" value={quoteLabel} /> : null}
				{durationLabel ? <Fact label="Duration" value={durationLabel} /> : null}
				{meetingAddress ? <Fact label="Meeting address" value={meetingAddress} wide /> : null}
				{recordingLabel ? (
					<Fact label="Recording" value={recordingLabel} wide>
						<p className="text-muted-foreground text-[12.5px] leading-[1.45]">
							Only parties who opted in can access the session recordings after the meeting.
						</p>
					</Fact>
				) : null}
			</div>
			{children}
		</MobileCard>
	)
}

type ClientKyc = {
	name: string
	governmentIdType: string | null
	front: { url: string; contentType: string } | null
	back: { url: string; contentType: string } | null
	loading: boolean
	error: boolean
	emptyMessage: string
	errorMessage: string
}

/** The client's KYC ID beside the document; Download PDF (the document) needs an ID on file. */
export function EnpClientIdCard({
	kyc,
	document,
}: {
	kyc: ClientKyc
	document: { fileObjectId: string; displayName: string } | null
}) {
	const [downloading, setDownloading] = React.useState(false)
	const images = [
		kyc.front ? { ...kyc.front, caption: "Front" } : null,
		kyc.back ? { ...kyc.back, caption: "Back" } : null,
	].filter(image => image !== null)
	const hasId = images.length > 0
	async function download() {
		if (!document || downloading) return
		setDownloading(true)
		try {
			await downloadReviewFile(document.fileObjectId, document.displayName)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download document")
		} finally {
			setDownloading(false)
		}
	}
	return (
		<MobileCard label="Client ID" className="space-y-3">
			<CardHeading>Client ID</CardHeading>
			{kyc.loading ? (
				<p className="text-muted-foreground text-sm" role="status">
					Loading the client’s ID…
				</p>
			) : kyc.error || !hasId ? (
				<div className="text-muted-foreground flex items-center gap-3 rounded-xl border border-dashed bg-[color-mix(in_oklab,var(--foreground)_2.5%,var(--background))] p-3 text-[13px] leading-[1.4]">
					<span className="bg-card text-foreground flex size-9 shrink-0 items-center justify-center rounded-[10px] border">
						<HugeiconsIcon icon={IdIcon} className="size-5" aria-hidden />
					</span>
					<span>{kyc.error ? kyc.errorMessage : kyc.emptyMessage}</span>
				</div>
			) : (
				<div className="space-y-3">
					<p className="text-muted-foreground text-[13px]">
						{kyc.name}
						{kyc.governmentIdType ? ` · ${kyc.governmentIdType}` : ""}
					</p>
					{images.map(image => (
						<figure key={image.caption} className="space-y-1.5">
							{/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived KYC URL */}
							<img
								src={image.url}
								alt={`${kyc.name} government ID ${image.caption.toLowerCase()}`}
								className="bg-muted w-full rounded-xl border object-contain"
							/>
							<figcaption className="text-muted-foreground text-xs">{image.caption}</figcaption>
						</figure>
					))}
				</div>
			)}
			{document ? (
				<Button
					type="button"
					variant="outline"
					className="h-11 w-full rounded-xl text-sm"
					disabled={!hasId || kyc.loading || downloading}
					onClick={() => void download()}
				>
					<HugeiconsIcon icon={Download04Icon} className="size-[18px]" aria-hidden />
					Download PDF
				</Button>
			) : null}
		</MobileCard>
	)
}

/** Loads the client's proof into an object URL while `open`. */
function useProofFile(appointmentId: string, open: boolean) {
	const [proof, setProof] = React.useState<{ url: string; mimeType: string } | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	React.useEffect(() => {
		if (!open) return
		let cancelled = false
		let url: string | null = null
		setProof(null)
		setError(null)
		void fetchQuotePaymentProof(appointmentId)
			.then(file => {
				if (cancelled) return
				url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mimeType }))
				setProof({ url, mimeType: file.mimeType })
			})
			.catch(err => {
				if (cancelled) return
				setError(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			})
		return () => {
			cancelled = true
			if (url) URL.revokeObjectURL(url)
		}
	}, [appointmentId, open])
	return { proof, error }
}

/**
 * "Proof of payment" bottom sheet: the proof (tap to zoom in the existing proof viewer),
 * its reference, amount and time, then Reject payment / Confirm payment. Reject asks for
 * a reason first. Same mutations and messages as the desktop ExternalPaymentReviewCard.
 */
export function EnpProofOfPaymentSheet({
	appointmentId,
	open,
	onOpenChange,
}: {
	appointmentId: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const status = usePaymentStatus(appointmentId)
	const summary = status?.externalPayment
	const confirm = useConfirmExternalQuotePaymentMutation()
	const reject = useRejectExternalQuotePaymentMutation()
	const [step, setStep] = React.useState<"proof" | "reject">("proof")
	const [reason, setReason] = React.useState("")
	const [zoomOpen, setZoomOpen] = React.useState(false)
	const { proof, error } = useProofFile(appointmentId, open)
	const busy = confirm.isPending || reject.isPending
	const reasonId = `enp-proof-reject-reason-${appointmentId}`

	function close() {
		onOpenChange(false)
		setStep("proof")
		setReason("")
	}

	function handleConfirm() {
		confirm.mutate(
			{ id: appointmentId },
			{
				onSuccess: () => {
					toast.success("Payment confirmed — the appointment is booked")
					close()
				},
				onError: err =>
					toast.error(getOrpcMutationErrorMessage(err, "Could not confirm the payment")),
			}
		)
	}

	function handleReject(event: React.FormEvent) {
		event.preventDefault()
		const trimmed = reason.trim()
		if (!trimmed || reject.isPending) return
		reject.mutate(
			{ id: appointmentId, reason: trimmed },
			{
				onSuccess: () => {
					toast.success("The client was asked to upload a new proof of payment")
					close()
				},
				onError: err =>
					toast.error(getOrpcMutationErrorMessage(err, "Could not reject the payment")),
			}
		)
	}

	const submittedAt = formatSubmittedAt(summary?.proofSubmittedAt)
	const amount = status ? amountDuePhp(status) : 0
	const proofIsImage = Boolean(proof?.mimeType.startsWith("image/"))

	return (
		<>
			<Sheet
				open={open}
				onOpenChange={value => {
					if (!value) close()
				}}
			>
				<SheetContent
					side="bottom"
					showCloseButton={false}
					data-testid="enp-proof-sheet"
					className="bg-card text-card-foreground gap-0 rounded-t-[20px] border-t-0 p-0 shadow-[0_-8px_28px_rgb(0_0_0/0.25)] data-[side=bottom]:max-h-[92lvh]"
				>
					<div aria-hidden="true" className="flex h-6 shrink-0 items-center justify-center pt-2">
						<span className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
					</div>
					{step === "proof" ? (
						<>
							<div className="flex shrink-0 items-center justify-between gap-2 pt-0.5 pr-2 pb-1 pl-5">
								<SheetTitle className="text-lg font-bold">Proof of payment</SheetTitle>
								<button
									type="button"
									aria-label="Close"
									onClick={close}
									className="text-muted-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2"
								>
									<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
								</button>
							</div>
							<SheetDescription className="sr-only">
								Check the client&apos;s proof, then confirm or reject the payment.
							</SheetDescription>
							<div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4">
								<div className="bg-muted/60 relative flex min-h-56 items-center justify-center overflow-hidden rounded-2xl border p-4">
									{error ? (
										<p className="text-muted-foreground text-center text-sm">{error}</p>
									) : !proof ? (
										<p className="text-muted-foreground text-sm" role="status">
											Loading proof…
										</p>
									) : proofIsImage ? (
										<button
											type="button"
											aria-label="Zoom proof of payment"
											onClick={() => setZoomOpen(true)}
											className="focus-visible:ring-ring block rounded-xl outline-none focus-visible:ring-2"
										>
											{/* eslint-disable-next-line @next/next/no-img-element -- session-scoped blob */}
											<img
												src={proof.url}
												alt="Proof of payment"
												className="mx-auto max-h-[46lvh] w-auto max-w-full rounded-xl object-contain"
											/>
										</button>
									) : (
										<p className="text-muted-foreground text-center text-sm">
											The client sent a PDF. Tap zoom to open it.
										</p>
									)}
									{proof ? (
										<button
											type="button"
											aria-label="Open the proof full size"
											onClick={() => setZoomOpen(true)}
											className="focus-visible:ring-ring absolute right-3 bottom-3 flex size-10 items-center justify-center rounded-[10px] bg-neutral-800/85 text-white outline-none focus-visible:ring-2"
										>
											<HugeiconsIcon icon={SearchAddIcon} className="size-5" aria-hidden />
										</button>
									) : null}
								</div>
								<dl className="flex flex-col [&>div:first-child]:border-t-0">
									{summary?.referenceNo ? (
										<DetailRow label="Reference no." value={summary.referenceNo} />
									) : null}
									{amount > 0 ? <DetailRow label="Amount" value={formatPhp(amount)} /> : null}
									{submittedAt ? <DetailRow label="Submitted" value={submittedAt} /> : null}
								</dl>
								<p className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13.5px] leading-[1.4] text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
									<HugeiconsIcon
										icon={InformationCircleIcon}
										className="mt-px size-[18px] shrink-0"
										aria-hidden
									/>
									Check that the amount arrived in your account before confirming.
								</p>
							</div>
							<div className="grid shrink-0 grid-cols-2 gap-2.5 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
								<Button
									type="button"
									variant="outline"
									className={cn(
										SHEET_FOOTER_BUTTON,
										"text-destructive hover:text-destructive border-destructive/55 dark:border-rose-400/55 dark:text-rose-300"
									)}
									disabled={busy}
									onClick={() => setStep("reject")}
								>
									Reject payment
								</Button>
								<Button
									type="button"
									className={SHEET_FOOTER_BUTTON}
									disabled={busy}
									onClick={handleConfirm}
								>
									{confirm.isPending ? "Confirming…" : "Confirm payment"}
								</Button>
							</div>
						</>
					) : (
						<form onSubmit={handleReject} className="flex min-h-0 flex-1 flex-col">
							<div className="flex shrink-0 items-center justify-between gap-2 pt-0.5 pr-2 pb-1 pl-5">
								<SheetTitle className="text-lg font-bold">Reject proof of payment</SheetTitle>
								<button
									type="button"
									aria-label="Close"
									onClick={close}
									className="text-muted-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2"
								>
									<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
								</button>
							</div>
							<div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pb-6">
								<SheetDescription className="text-muted-foreground text-sm">
									Tell the client what&apos;s wrong so they can send a new proof.
								</SheetDescription>
								<div className="space-y-1.5">
									<Label htmlFor={reasonId} className="text-sm font-semibold">
										Reason
									</Label>
									<Textarea
										id={reasonId}
										value={reason}
										onChange={event => setReason(event.target.value)}
										maxLength={REJECT_REASON_MAX}
										rows={4}
										placeholder="e.g. The amount hasn't arrived in my account yet."
										disabled={reject.isPending}
										className="min-h-28 rounded-xl text-base"
									/>
									<p className="text-muted-foreground text-right text-xs tabular-nums">
										{reason.length} / {REJECT_REASON_MAX}
									</p>
								</div>
							</div>
							<div className="grid shrink-0 grid-cols-2 gap-2.5 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
								<Button
									type="button"
									variant="outline"
									className={SHEET_FOOTER_BUTTON}
									disabled={reject.isPending}
									onClick={() => setStep("proof")}
								>
									Back
								</Button>
								<Button
									type="submit"
									className={cn(
										SHEET_FOOTER_BUTTON,
										"bg-destructive hover:bg-destructive/90 text-white"
									)}
									disabled={!reason.trim() || reject.isPending}
								>
									{reject.isPending ? "Rejecting…" : "Reject proof"}
								</Button>
							</div>
						</form>
					)}
				</SheetContent>
			</Sheet>
			<ExternalPaymentProofDialog
				appointmentId={appointmentId}
				open={zoomOpen}
				onOpenChange={setZoomOpen}
				referenceNo={summary?.referenceNo}
			/>
		</>
	)
}

/**
 * The bottom of the page: room for the dock, the Documents sheet (with the round QChat
 * button on its edge while collapsed), the pinned footer and the proof sheet.
 */
export function EnpQuoteSentMobileDock({
	request,
	documents,
	uploadViewer,
	canUploadVersions,
	uploadClosedReason,
	chatPeerId,
	showChat,
	onOpenChat,
	showCancel,
	cancelDisabled,
	onCancelQuote,
	cancelAction,
	paymentNotice,
	proofAppointmentId,
	proofSubmitted,
}: {
	request: DocumentReviewRequest
	documents: UploadedDocument[]
	uploadViewer: "client" | "assigned-enp" | "other"
	canUploadVersions: boolean
	uploadClosedReason: string | null
	chatPeerId: string | null
	showChat: boolean
	onOpenChat: () => void
	showCancel: boolean
	cancelDisabled?: boolean
	onCancelQuote?: () => void
	/**
	 * Replaces the built-in Cancel quote button (the appointments page brings its own
	 * cancel dialog). Style it with `ENP_QUOTE_FOOTER_BUTTON` + `ENP_QUOTE_CANCEL_BUTTON`.
	 */
	cancelAction?: React.ReactNode
	/** Send payment notice (the payment-window picker); null when the quote needs no payment. */
	paymentNotice: { appointmentId: string; quoteExpiresAt: string | null | undefined } | null
	proofAppointmentId: string | null
	proofSubmitted: boolean
}) {
	const [sheetExpanded, setSheetExpanded] = React.useState(false)
	const [proofOpen, setProofOpen] = React.useState(false)
	const stateB = proofSubmitted && Boolean(proofAppointmentId)
	const hasCancel = showCancel || Boolean(cancelAction)
	const footerCount = stateB ? 1 : Number(hasCancel) + Number(Boolean(paymentNotice))
	const replaceViewer = uploadViewer !== "other" && !request.ctc ? uploadViewer : null
	const documentKeyFor = (fileObjectId: string) => {
		const file = request.files.find(item => item.fileObjectId === fileObjectId)
		return file?.documentKey ?? fileObjectId
	}
	const showFab = showChat && !sheetExpanded
	return (
		<>
			{/* Room so the content above stays reachable over the collapsed sheet and footer. */}
			<div
				aria-hidden
				className={
					showChat
						? "h-[calc(14.5rem+max(1rem,env(safe-area-inset-bottom)))]"
						: "h-[calc(11rem+max(1rem,env(safe-area-inset-bottom)))]"
				}
			/>
			<UploadedDocumentsSheet
				documents={documents}
				title="Documents"
				label="Documents"
				onExpandedChange={setSheetExpanded}
				hideRowPreview
				hint="Check it against the client's government ID. If anything is wrong, Replace uploads a new version."
				floatingAction={
					showFab ? (
						<Button
							type="button"
							size="icon"
							aria-label="Open QChat"
							data-testid="enp-qchat-fab"
							className="bg-primary text-primary-foreground relative size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
							onClick={onOpenChat}
						>
							<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />
							<DmPeerUnreadBadge peerUserId={chatPeerId} />
						</Button>
					) : undefined
				}
				renderRowMeta={doc => (
					<>
						<span className="text-muted-foreground block text-xs">
							{formatBytes(doc.sizeBytes)} · Latest version
						</span>
						<Badge className="bg-primary/10 text-primary mt-1 h-5 rounded-full px-2 text-[11px] font-semibold">
							Used for signing
						</Badge>
					</>
				)}
				renderRowActions={(doc, _index, { openPreview }) => (
					<div className={cn("grid gap-2", replaceViewer ? "grid-cols-2" : "grid-cols-1")}>
						<Button
							type="button"
							variant="outline"
							className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
							aria-label={`View ${doc.displayName}`}
							onClick={openPreview}
						>
							<HugeiconsIcon icon={EyeIcon} className="size-[18px]" aria-hidden />
							View
						</Button>
						{replaceViewer ? (
							<ReplaceReviewFileVersionButton
								request={request}
								documentKey={documentKeyFor(doc.fileObjectId)}
								displayName={doc.displayName}
								viewer={replaceViewer}
								className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
								icon={<HugeiconsIcon icon={RepeatIcon} className="size-[18px]" aria-hidden />}
								disabled={!canUploadVersions}
								disabledReason={
									canUploadVersions
										? (uploadClosedReason ?? undefined)
										: "Available after the client has paid the quote"
								}
							/>
						) : null}
					</div>
				)}
			/>
			{footerCount > 0 ? (
				<div
					data-testid="enp-quote-footer"
					className={cn(
						"bg-card pointer-events-none fixed inset-x-0 bottom-0 z-40 grid gap-2.5 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]",
						footerCount > 1 ? "grid-cols-2" : "grid-cols-1"
					)}
				>
					{stateB ? (
						<Button
							type="button"
							className={ENP_QUOTE_FOOTER_BUTTON}
							onClick={() => setProofOpen(true)}
						>
							<HugeiconsIcon icon={EyeIcon} className="size-5" aria-hidden />
							View proof
						</Button>
					) : (
						<>
							{cancelAction ??
								(showCancel ? (
									<Button
										type="button"
										variant="outline"
										className={cn(ENP_QUOTE_FOOTER_BUTTON, ENP_QUOTE_CANCEL_BUTTON)}
										disabled={cancelDisabled}
										onClick={onCancelQuote}
									>
										Cancel quote
									</Button>
								) : null)}
							{paymentNotice ? (
								<QuotePaymentDeadlineControl
									presentation="sheet"
									appointmentId={paymentNotice.appointmentId}
									quoteExpiresAt={paymentNotice.quoteExpiresAt}
									triggerClassName={cn(
										ENP_QUOTE_FOOTER_BUTTON,
										// Mobile: "Send payment notice" must fit beside Cancel quote.
										"max-md:px-1.5 max-md:text-[13px]"
									)}
								/>
							) : null}
						</>
					)}
				</div>
			) : null}
			{proofAppointmentId ? (
				<EnpProofOfPaymentSheet
					appointmentId={proofAppointmentId}
					open={proofOpen}
					onOpenChange={setProofOpen}
				/>
			) : null}
		</>
	)
}
