"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	CTC_DENIAL_EXPLANATION_MAX,
	CTC_DENIAL_REASON_LABELS,
	CtcDenialReasonEnum,
	type CtcDenialReason,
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
	openCtcRequestLetterPdf,
	useApproveCtcReviewMutation,
	useDenyCtcReviewMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"

type CtcDecisionRequest = Pick<
	DocumentReviewRequest,
	"id" | "status" | "requiresCtcDecision" | "ctcDecision" | "enpId"
> & { files?: DocumentReviewRequest["files"] }

/** RON-127: open each Certified True Copy document's e-signed Copy Request letter. */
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
					{letters.length > 1 && file.displayName ? ` · ${file.displayName}` : ""}
				</Button>
			))}
		</div>
	)
}

/**
 * RON-125 — Certified True Copy decision.
 *
 * ENP view: once the client has paid, Approve (signing starts, Notice of Approval) or Deny
 * (reasons + explanation, Notice of Denial, no refund). Client view: the decision outcome.
 * Renders nothing for requests that are not Certified True Copies.
 */
export function CtcDecisionPanel({
	request,
	viewerIsAssignedEnp,
}: {
	request: CtcDecisionRequest
	viewerIsAssignedEnp: boolean
}) {
	const approve = useApproveCtcReviewMutation()
	const [denyOpen, setDenyOpen] = React.useState(false)

	if (!request.requiresCtcDecision) return null

	if (request.ctcDecision?.decision === "denied") {
		return <CtcDenialSummary decision={request.ctcDecision} />
	}
	if (request.ctcDecision?.decision === "approved") {
		return (
			<p className="text-sm text-green-700 dark:text-green-400" role="status">
				Certified True Copy request approved. Certification is in progress.
			</p>
		)
	}
	if (request.status !== "awaiting_enp_approval") return null

	if (!viewerIsAssignedEnp) {
		return (
			<p className="text-muted-foreground text-sm" role="status">
				Payment received. Waiting for the ENP to approve your Certified True Copy request.
			</p>
		)
	}

	async function onApprove() {
		try {
			await approve.mutateAsync({ id: request.id })
			toast.success("Approved. The client was sent the Notice of Approval.")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not approve the request")
		}
	}

	return (
		<section
			aria-label="Certified True Copy decision"
			className="space-y-3 rounded-lg border border-orange-500/40 bg-orange-500/5 p-4"
		>
			<div className="space-y-1">
				<p className="text-sm font-semibold">Certified True Copy: your decision</p>
				<p className="text-muted-foreground text-sm">
					The client paid. Approve to start certification and send the Notice of Approval, or deny
					with reasons. A denied request is not refunded.
				</p>
			</div>
			<CtcRequestLetterLinks request={request} />
			<div className="flex flex-wrap gap-2">
				<Button onClick={() => void onApprove()} disabled={approve.isPending}>
					{approve.isPending ? "Approving…" : "Approve"}
				</Button>
				<Button
					variant="destructive"
					onClick={() => setDenyOpen(true)}
					disabled={approve.isPending}
				>
					Deny
				</Button>
			</div>
			<DenyCtcDialog requestId={request.id} open={denyOpen} onOpenChange={setDenyOpen} />
		</section>
	)
}

function CtcDenialSummary({
	decision,
}: {
	decision: NonNullable<DocumentReviewRequest["ctcDecision"]>
}) {
	return (
		<section
			aria-label="Certified True Copy denial"
			className="border-destructive/40 space-y-2 rounded-lg border p-4 text-sm"
		>
			<p className="font-semibold">Certified True Copy request declined</p>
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
		</section>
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
	const [reasons, setReasons] = React.useState<CtcDenialReason[]>([])
	const [otherReason, setOtherReason] = React.useState("")
	const [explanation, setExplanation] = React.useState("")

	React.useEffect(() => {
		if (!open) return
		setReasons([])
		setOtherReason("")
		setExplanation("")
	}, [open])

	const needsOther = reasons.includes("other")
	const canSubmit =
		reasons.length > 0 && explanation.trim().length > 0 && (!needsOther || otherReason.trim())

	function toggle(reason: CtcDenialReason, checked: boolean) {
		setReasons(current =>
			checked ? [...current, reason] : current.filter(value => value !== reason)
		)
	}

	async function submit() {
		if (!canSubmit) return
		try {
			await deny.mutateAsync({
				id: requestId,
				reasons,
				otherReason: needsOther ? otherReason.trim() : undefined,
				explanation: explanation.trim(),
			})
			toast.success("Denied. The client was sent the Notice of Denial.")
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not deny the request")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Deny Certified True Copy request</DialogTitle>
					<DialogDescription>
						Pick the reasons and explain the decision. The client receives a Notice of Denial. The
						fee is not refunded.
					</DialogDescription>
				</DialogHeader>

				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium">Reason for denial</legend>
					{CtcDenialReasonEnum.options.map(reason => {
						const id = `ctc-deny-${reason}`
						return (
							<div key={reason} className="flex items-start gap-2">
								<Checkbox
									id={id}
									checked={reasons.includes(reason)}
									onCheckedChange={checked => toggle(reason, checked === true)}
								/>
								<Label htmlFor={id} className="text-sm leading-snug font-normal">
									{CTC_DENIAL_REASON_LABELS[reason]}
								</Label>
							</div>
						)
					})}
					{needsOther ? (
						<Input
							aria-label="Other reason"
							value={otherReason}
							onChange={e => setOtherReason(e.target.value)}
							maxLength={500}
							placeholder="Specify the other reason"
						/>
					) : null}
				</fieldset>

				<div className="space-y-1.5">
					<Label htmlFor="ctc-deny-explanation">Explanation of decision</Label>
					<Textarea
						id="ctc-deny-explanation"
						value={explanation}
						onChange={e => setExplanation(e.target.value)}
						maxLength={CTC_DENIAL_EXPLANATION_MAX}
						rows={4}
						placeholder="Give a specific, factual explanation without disclosing confidential information."
					/>
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)} disabled={deny.isPending}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => void submit()}
						disabled={!canSubmit || deny.isPending}
					>
						{deny.isPending ? "Denying…" : "Deny request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
