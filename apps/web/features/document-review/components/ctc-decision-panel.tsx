"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	CTC_COMMISSION_VERIFICATION_LABELS,
	CTC_DENIAL_EXPLANATION_MAX,
	CTC_DENIAL_REASON_DESCRIPTIONS,
	CTC_DENIAL_REASON_LABELS,
	CTC_RECORD_FOR_RELEASE_LABELS,
	CTC_RECORD_VERIFICATION_LABELS,
	CTC_STAGE_LABELS,
	CtcCommissionVerificationEnum,
	CtcDenialReasonEnum,
	ctcQuoteEdstAmountPhp,
	CtcRecordForReleaseEnum,
	CtcRecordVerificationEnum,
	normalizeEdstAtcCode,
	parseEdstAmountPhp,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import {
	EnpExternalPaymentSetupFields,
	useEnpExternalPaymentSetup,
} from "@/features/appointments/components/enp-external-payment-setup"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	EdstQuoteAttach,
	resizeEdstStampDrafts,
	type EdstQuoteStampDraft,
} from "@/features/edst/components/edst-quote-attach"
import { env } from "@/env"

import {
	openCtcRequestLetterPdf,
	useApproveCtcReviewMutation,
	useDenyCtcReviewMutation,
	useSendCtcQuoteMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import {
	approveCtcFormError,
	ctcEdstError,
	ctcFeeError,
	denyCtcFormError,
	EMPTY_APPROVE_CTC_FORM,
	EMPTY_DENY_CTC_FORM,
	toApproveCtcInput,
	toDenyCtcInput,
	toggleValue,
	type ApproveCtcFormState,
	type DenyCtcFormState,
} from "../lib/ctc-decision-form"
import { CtcLetterButton as LetterDownloadButton } from "./ctc-letter-button"

type CtcDecisionRequest = Pick<
	DocumentReviewRequest,
	"id" | "status" | "ctc" | "ctcDecision" | "enpId"
> & {
	files?: DocumentReviewRequest["files"]
	quoteTotalPhp?: DocumentReviewRequest["quoteTotalPhp"]
}

/** RON-127: open the principal's e-signed Copy Request letter. */
export function CtcRequestLetterLinks({ request }: { request: CtcDecisionRequest }) {
	const letters = (request.files ?? []).filter(file => file.ctcRequestLetter)
	if (letters.length === 0) return null
	async function open(fileObjectId: string) {
		try {
			await openCtcRequestLetterPdf({ id: request.id, fileObjectId })
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open the Copy Request letter")
		}
	}
	return (
		<div className="flex flex-wrap gap-2">
			{letters.map(file => (
				<Button
					key={file.fileObjectId}
					type="button"
					variant="outline"
					size="sm"
					onClick={() => void open(file.fileObjectId)}
				>
					View signed Copy Request
				</Button>
			))}
		</div>
	)
}

/** RON-127: the required supporting uploads, for identity and record lookup. */
function CtcSupportingFileLinks({ request }: { request: CtcDecisionRequest }) {
	const files = request.ctc?.supportingFiles
	if (!files) return null
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const links = [
		{ label: "Valid ID", id: files.validIdFileObjectId },
		...(files.authorityFileObjectId
			? [{ label: "Proof of authority", id: files.authorityFileObjectId }]
			: []),
		...(files.principalCopyFileObjectId
			? [{ label: "Principal's copy", id: files.principalCopyFileObjectId }]
			: []),
	]
	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<span className="text-muted-foreground">Supporting files:</span>
			{links.map(link => (
				<a
					key={link.id}
					className="text-primary underline-offset-2 hover:underline"
					href={`${base}/v1/files/${encodeURIComponent(link.id)}`}
					target="_blank"
					rel="noopener noreferrer"
				>
					{link.label}
				</a>
			))}
			{files.actingOnBehalf ? (
				<span className="text-muted-foreground">(acting for another person or organization)</span>
			) : null}
		</div>
	)
}

/**
 * RON-125 — Certified True Copy decision.
 *
 * Originating ENP: while the request is Received / Under Review, Approve (official Approval
 * letter; status Approved (Awaiting Payment); the fee quote comes next) or Deny (official Denial
 * letter; status Denied; no fee, no payment). Others (principal, secretary): status and letters.
 * Renders nothing for requests that are not Certified True Copies.
 */
export function CtcDecisionPanel({
	request,
	viewerIsAssignedEnp,
}: {
	request: CtcDecisionRequest
	viewerIsAssignedEnp: boolean
}) {
	const [approveOpen, setApproveOpen] = React.useState(false)
	const [denyOpen, setDenyOpen] = React.useState(false)
	const [quoteOpen, setQuoteOpen] = React.useState(false)
	const ctc = request.ctc
	if (!ctc) return null
	const decision = request.ctcDecision
	const open = !decision && (ctc.stage === "received" || ctc.stage === "under_review")

	return (
		<section
			aria-label="Certified True Copy request"
			className="space-y-3 rounded-lg border border-orange-500/40 bg-orange-500/5 p-4"
		>
			<div className="space-y-1">
				<p className="text-sm font-semibold">
					Certified True Copy · {ctc.referenceNo} · {CTC_STAGE_LABELS[ctc.stage]}
				</p>
				{open && viewerIsAssignedEnp ? (
					<p className="text-muted-foreground text-sm">
						Review the Copy Request letter, the supporting files and the ENB record, then approve or
						deny. Approving sends the official Approval letter; you then send the fee quote. Denying
						sends the official Denial letter and ends the request with no payment.
					</p>
				) : open ? (
					<p className="text-muted-foreground text-sm">
						Waiting for the notary who notarized the record to review the request.
					</p>
				) : null}
			</div>
			<div className="flex flex-wrap gap-2">
				<CtcRequestLetterLinks request={request} />
				{decision?.letterAvailable ? (
					<LetterDownloadButton
						requestId={request.id}
						label={decision.decision === "approved" ? "Approval letter" : "Denial letter"}
					/>
				) : null}
			</div>
			<CtcSupportingFileLinks request={request} />
			{decision?.decision === "denied" ? <CtcDenialSummary decision={decision} /> : null}
			<CtcPaymentStageNote
				stage={ctc.stage}
				status={request.status}
				viewerIsAssignedEnp={viewerIsAssignedEnp}
				quoteTotalPhp={request.quoteTotalPhp ?? null}
			/>
			{viewerIsAssignedEnp &&
			ctc.stage === "approved_awaiting_payment" &&
			(request.status === "pending" || request.status === "quote_sent") ? (
				<>
					<Button onClick={() => setQuoteOpen(true)}>
						{request.status === "quote_sent" ? "Update fee quote" : "Send fee quote"}
					</Button>
					<SendCtcQuoteDialog requestId={request.id} open={quoteOpen} onOpenChange={setQuoteOpen} />
				</>
			) : null}
			{open && viewerIsAssignedEnp ? (
				<>
					<div className="flex flex-wrap gap-2">
						<Button onClick={() => setApproveOpen(true)}>Approve</Button>
						<Button variant="destructive" onClick={() => setDenyOpen(true)}>
							Deny
						</Button>
					</div>
					<ApproveCtcDialog
						requestId={request.id}
						open={approveOpen}
						onOpenChange={setApproveOpen}
					/>
					<DenyCtcDialog requestId={request.id} open={denyOpen} onOpenChange={setDenyOpen} />
				</>
			) : null}
		</section>
	)
}

/** RON-126: where the payment stands. Certification waits for the ENP to confirm payment. */
function CtcPaymentStageNote({
	stage,
	status,
	viewerIsAssignedEnp,
	quoteTotalPhp,
}: {
	stage: NonNullable<DocumentReviewRequest["ctc"]>["stage"]
	status: DocumentReviewRequest["status"]
	viewerIsAssignedEnp: boolean
	quoteTotalPhp: number | null
}) {
	if (stage === "approved_awaiting_payment") {
		const fee = quoteTotalPhp ? ` of ₱${quoteTotalPhp.toLocaleString("en-PH")}` : ""
		const text = viewerIsAssignedEnp
			? status === "quote_sent"
				? `Waiting for payment${fee}. Direct-payment proofs need your confirmation; online payments clear automatically before certification.`
				: "Approved. Set the fee and send the quote. Direct-payment proofs need your confirmation before certification."
			: status === "quote_sent"
				? `Approved. Choose an available method to pay the fee${fee}. Upload proof and a reference number for direct payments; the notary confirms them before certifying.`
				: "Approved. Your notary will send the fee quote."
		return (
			<p className="text-muted-foreground text-sm" role="status">
				{text}
			</p>
		)
	}
	if (stage === "paid_ready") {
		return (
			<p className="text-sm text-green-700 dark:text-green-400" role="status">
				{viewerIsAssignedEnp
					? "Payment confirmed. Ready for certification."
					: "Payment confirmed. Your notary will certify and release the copy."}
			</p>
		)
	}
	if (stage === "cancelled") {
		return (
			<p className="text-muted-foreground text-sm" role="status">
				{viewerIsAssignedEnp
					? "This request was cancelled. No certification is needed."
					: "This request was cancelled. You can submit a new Certified True Copy request from your Notarized documents."}
			</p>
		)
	}
	if (stage === "certified_released") {
		return (
			<p className="text-sm text-green-700 dark:text-green-400" role="status">
				{viewerIsAssignedEnp
					? "Certified and released. The principal was sent the release notice."
					: "Certified and released. Download the certified copy below."}
			</p>
		)
	}
	return null
}

export function SendCtcQuoteDialog({
	requestId,
	open,
	onOpenChange,
}: {
	requestId: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const send = useSendCtcQuoteMutation()
	const profileQ = useAuthProfileMeQuery()
	const externalPaymentSetup = useEnpExternalPaymentSetup({
		open,
		saved: profileQ.data?.externalPaymentDetails,
	})
	const [fee, setFee] = React.useState("")
	const [notes, setNotes] = React.useState("")
	// RON-223: eDST is required on a CTC; one stamp to start, amount and ATC always typed.
	const [edstCount, setEdstCount] = React.useState(1)
	const [edstStamps, setEdstStamps] = React.useState<EdstQuoteStampDraft[]>([
		{ amountPhp: "", atcCode: "" },
	])
	React.useEffect(() => {
		if (!open) return
		setFee("")
		setNotes("")
		setEdstCount(1)
		setEdstStamps([{ amountPhp: "", atcCode: "" }])
	}, [open])
	const feePhp = Number(fee)
	const feeError = ctcFeeError(fee)
	const edstError = ctcEdstError(edstCount, edstStamps[0])
	const formError = feeError ?? edstError
	const edstAmountPhp = ctcQuoteEdstAmountPhp({ edstCount, edstStamps })
	const feeForTotal = feeError ? 0 : feePhp
	const totalPhp = feeForTotal + edstAmountPhp

	async function submit() {
		if (formError) return
		const externalSetup = externalPaymentSetup.resolve()
		if (!externalSetup.ok) {
			toast.error(externalSetup.message)
			return
		}
		const shared = edstStamps[0]!
		try {
			await send.mutateAsync({
				id: requestId,
				feePhp,
				edstCount,
				edstStamps: [
					{
						amountPhp: parseEdstAmountPhp(shared.amountPhp),
						atcCode: normalizeEdstAtcCode(shared.atcCode) ?? shared.atcCode,
					},
				],
				...(externalSetup.externalPayment
					? { externalPayment: externalSetup.externalPayment }
					: {}),
				notes: notes.trim() || undefined,
			})
			toast.success(
				"Fee quote sent. The principal can now choose a payment method; direct payments require proof."
			)
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not send the quote")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Send Certified True Copy fee quote</DialogTitle>
					<DialogDescription>
						You decide the fee. A Certified True Copy is not exempt from documentary stamp tax, so
						add the eDST too; the principal pays the fee plus the eDST. The principal chooses an
						available payment method after you send the quote. Add direct-payment details below to
						offer GCash, Maya, or bank transfer; direct-payment proof must be confirmed before
						certification.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-1.5">
					<Label htmlFor="ctc-fee">Fee (₱)</Label>
					<Input
						id="ctc-fee"
						inputMode="numeric"
						value={fee}
						onChange={e => setFee(e.target.value.replace(/[^\d]/g, ""))}
						placeholder="e.g. 500"
					/>
				</div>
				<EdstQuoteAttach
					editable
					chargedSeparately
					minCount={1}
					count={edstCount}
					stamps={edstStamps}
					documentType="Certified True Copy"
					onCountChange={next => {
						setEdstCount(next)
						setEdstStamps(current => resizeEdstStampDrafts(current, next))
					}}
					onStampsChange={setEdstStamps}
				/>
				<dl aria-label="Quote breakdown" className="space-y-1 rounded-md border p-3 text-sm">
					<div className="flex justify-between gap-3">
						<dt className="text-muted-foreground">Notarial fee</dt>
						<dd className="tabular-nums">₱{feeForTotal.toLocaleString("en-PH")}</dd>
					</div>
					<div className="flex justify-between gap-3">
						<dt className="text-muted-foreground">eDST</dt>
						<dd className="tabular-nums">₱{edstAmountPhp.toLocaleString("en-PH")}</dd>
					</div>
					<div className="flex justify-between gap-3 border-t pt-1 font-semibold">
						<dt>Total the principal pays</dt>
						<dd className="tabular-nums">₱{totalPhp.toLocaleString("en-PH")}</dd>
					</div>
				</dl>
				<EnpExternalPaymentSetupFields
					state={externalPaymentSetup}
					disabled={send.isPending}
					idPrefix="ctc-quote-external"
				/>
				<div className="space-y-1.5">
					<Label htmlFor="ctc-quote-notes">Notes to the principal (optional)</Label>
					<Textarea
						id="ctc-quote-notes"
						value={notes}
						onChange={e => setNotes(e.target.value)}
						rows={2}
					/>
				</div>
				{formError ? (
					<p className="text-muted-foreground text-xs" role="status">
						Still needed: {formError}
					</p>
				) : null}
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)} disabled={send.isPending}>
						Cancel
					</Button>
					<Button onClick={() => void submit()} disabled={Boolean(formError) || send.isPending}>
						{send.isPending ? "Sending…" : "Send quote"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function CtcDenialSummary({
	decision,
}: {
	decision: NonNullable<DocumentReviewRequest["ctcDecision"]>
}) {
	return (
		<div className="border-destructive/40 space-y-2 rounded-md border p-3 text-sm">
			<p className="font-semibold">Request declined. No payment is due.</p>
			<ul className="text-muted-foreground list-disc space-y-1 pl-5">
				{decision.reasons.map(reason => (
					<li key={reason}>
						{reason === "other"
							? `Other: ${decision.otherReason ?? "Not specified"}`
							: CTC_DENIAL_REASON_LABELS[reason]}
					</li>
				))}
			</ul>
			{decision.explanation ? (
				<p className="whitespace-pre-wrap">
					<span className="font-medium">Explanation: </span>
					{decision.explanation}
				</p>
			) : null}
			{decision.additionalRequirements.length ? (
				<div>
					<p className="font-medium">To resubmit, provide:</p>
					<ol className="list-decimal pl-5">
						{decision.additionalRequirements.map(item => (
							<li key={item}>{item}</li>
						))}
					</ol>
				</div>
			) : null}
		</div>
	)
}

function CheckOption({
	id,
	checked,
	onChange,
	children,
}: {
	id: string
	checked: boolean
	onChange: (checked: boolean) => void
	children: React.ReactNode
}) {
	return (
		<div className="flex items-start gap-2">
			<Checkbox id={id} checked={checked} onCheckedChange={value => onChange(value === true)} />
			<Label htmlFor={id} className="text-sm leading-snug font-normal">
				{children}
			</Label>
		</div>
	)
}

export function ApproveCtcDialog({
	requestId,
	open,
	onOpenChange,
}: {
	requestId: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const approve = useApproveCtcReviewMutation()
	const [form, setForm] = React.useState<ApproveCtcFormState>(EMPTY_APPROVE_CTC_FORM)
	React.useEffect(() => {
		if (open) setForm(EMPTY_APPROVE_CTC_FORM)
	}, [open])
	const error = approveCtcFormError(form)
	const set = (patch: Partial<ApproveCtcFormState>) =>
		setForm(current => ({ ...current, ...patch }))

	async function submit() {
		if (error) return
		try {
			await approve.mutateAsync(toApproveCtcInput(requestId, form))
			toast.success(
				"Approved. The principal was sent the Approval letter. Send the fee quote next."
			)
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not approve the request")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Approve Certified True Copy request</DialogTitle>
					<DialogDescription>
						Your verification results go on the official Notice of Approval and Confirmation, signed
						by you. Mode and Date of Release go on the release notice after payment and
						certification.
					</DialogDescription>
				</DialogHeader>

				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium">
						II.1 Electronic Notarial Commission Verification
					</legend>
					{CtcCommissionVerificationEnum.options.map(key => (
						<CheckOption
							key={key}
							id={`ctc-commission-${key}`}
							checked={form.commissionVerification.includes(key)}
							onChange={on =>
								set({ commissionVerification: toggleValue(form.commissionVerification, key, on) })
							}
						>
							{CTC_COMMISSION_VERIFICATION_LABELS[key]}
						</CheckOption>
					))}
					<div className="flex flex-wrap items-end gap-3 pt-1">
						<div className="space-y-1">
							<Label htmlFor="ctc-valid-from" className="text-xs">
								Commission validity (if verified): From
							</Label>
							<Input
								id="ctc-valid-from"
								type="date"
								value={form.commissionValidFrom}
								onChange={e => set({ commissionValidFrom: e.target.value })}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="ctc-valid-to" className="text-xs">
								To
							</Label>
							<Input
								id="ctc-valid-to"
								type="date"
								value={form.commissionValidTo}
								onChange={e => set({ commissionValidTo: e.target.value })}
							/>
						</div>
					</div>
				</fieldset>

				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium">
						II.2 Electronic Notarial Record Verification
					</legend>
					{CtcRecordVerificationEnum.options.map(key => (
						<CheckOption
							key={key}
							id={`ctc-record-${key}`}
							checked={form.recordVerification.includes(key)}
							onChange={on =>
								set({ recordVerification: toggleValue(form.recordVerification, key, on) })
							}
						>
							{CTC_RECORD_VERIFICATION_LABELS[key]}
						</CheckOption>
					))}
				</fieldset>

				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium">III. Records approved for release</legend>
					{CtcRecordForReleaseEnum.options.map(key => (
						<CheckOption
							key={key}
							id={`ctc-release-${key}`}
							checked={form.recordsApproved.includes(key)}
							onChange={on => set({ recordsApproved: toggleValue(form.recordsApproved, key, on) })}
						>
							{CTC_RECORD_FOR_RELEASE_LABELS[key]}
						</CheckOption>
					))}
					{form.recordsApproved.includes("other") ? (
						<Input
							aria-label="Other record approved for release"
							value={form.recordsApprovedOther}
							onChange={e => set({ recordsApprovedOther: e.target.value })}
							maxLength={500}
							placeholder="Specify the other record"
						/>
					) : null}
				</fieldset>

				<div className="space-y-1.5">
					<Label htmlFor="ctc-attachments">Additional attachments (optional, one per line)</Label>
					<Textarea
						id="ctc-attachments"
						value={form.additionalAttachments}
						onChange={e => set({ additionalAttachments: e.target.value })}
						rows={2}
						placeholder="The Copy Request letter and its supporting files are listed already."
					/>
				</div>

				{error ? (
					<p className="text-muted-foreground text-xs" role="status">
						Still needed: {error}
					</p>
				) : null}
				<DialogFooter>
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={approve.isPending}
					>
						Cancel
					</Button>
					<Button onClick={() => void submit()} disabled={Boolean(error) || approve.isPending}>
						{approve.isPending ? "Approving…" : "Approve and send letter"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

export function DenyCtcDialog({
	requestId,
	open,
	onOpenChange,
}: {
	requestId: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const deny = useDenyCtcReviewMutation()
	const [form, setForm] = React.useState<DenyCtcFormState>(EMPTY_DENY_CTC_FORM)
	React.useEffect(() => {
		if (open) setForm(EMPTY_DENY_CTC_FORM)
	}, [open])
	const error = denyCtcFormError(form)
	const set = (patch: Partial<DenyCtcFormState>) => setForm(current => ({ ...current, ...patch }))

	async function submit() {
		if (error) return
		try {
			await deny.mutateAsync(toDenyCtcInput(requestId, form))
			toast.success("Denied. The principal was sent the Denial letter. No fee is collected.")
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not deny the request")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Deny Certified True Copy request</DialogTitle>
					<DialogDescription>
						The principal receives the official Notice of Declined Request, signed by you. The
						request ends here; no fee is quoted or collected. The principal may submit a new
						request.
					</DialogDescription>
				</DialogHeader>

				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium">II. Reasons</legend>
					{CtcDenialReasonEnum.options.map(reason => (
						<CheckOption
							key={reason}
							id={`ctc-deny-${reason}`}
							checked={form.reasons.includes(reason)}
							onChange={on => set({ reasons: toggleValue(form.reasons, reason, on) })}
						>
							<span className="font-medium">{CTC_DENIAL_REASON_LABELS[reason]}</span>
							{reason !== "other" ? (
								<span className="text-muted-foreground">
									{" "}
									– {CTC_DENIAL_REASON_DESCRIPTIONS[reason]}
								</span>
							) : null}
						</CheckOption>
					))}
					{form.reasons.includes("other") ? (
						<Input
							aria-label="Other reason"
							value={form.otherReason}
							onChange={e => set({ otherReason: e.target.value })}
							maxLength={500}
							placeholder="Specify the other reason"
						/>
					) : null}
				</fieldset>

				<div className="space-y-1.5">
					<Label htmlFor="ctc-deny-explanation">III. Explanation</Label>
					<Textarea
						id="ctc-deny-explanation"
						value={form.explanation}
						onChange={e => set({ explanation: e.target.value })}
						maxLength={CTC_DENIAL_EXPLANATION_MAX}
						rows={4}
						placeholder="Give a specific, factual explanation without disclosing confidential information."
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="ctc-deny-requirements">
						Additional requirements for resubmission (optional, one per line)
					</Label>
					<Textarea
						id="ctc-deny-requirements"
						value={form.additionalRequirements}
						onChange={e => set({ additionalRequirements: e.target.value })}
						rows={3}
					/>
				</div>

				{error ? (
					<p className="text-muted-foreground text-xs" role="status">
						Still needed: {error}
					</p>
				) : null}
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)} disabled={deny.isPending}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => void submit()}
						disabled={Boolean(error) || deny.isPending}
					>
						{deny.isPending ? "Denying…" : "Deny and send letter"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
