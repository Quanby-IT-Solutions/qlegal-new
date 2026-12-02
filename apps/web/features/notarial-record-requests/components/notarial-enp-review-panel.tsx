"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	CONFIRMED_ARRANGEMENT_LABELS,
	IDENTITY_VERIFICATION_LABELS,
	IDENTITY_VERIFICATION_OPTIONS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_DENIAL_REASON_LABELS,
	INSPECTION_DENIAL_REASONS,
	INSPECTION_METHOD_LABELS,
	INSPECTION_NATURE_LABELS,
	INSPECTION_NATURE_OPTIONS,
	INSPECTION_OUTCOME_LABELS,
	INSPECTION_OUTCOMES,
	REPRODUCTION_APPROVED_ITEM_LABELS,
	REPRODUCTION_APPROVED_ITEMS,
	REPRODUCTION_RELEASE_MODE_LABELS,
	REPRODUCTION_RELEASE_MODES,
	REQUEST_ASSESSMENT_LABELS,
	REQUEST_ASSESSMENT_OPTIONS,
	UNABLE_TO_VERIFY_REASON_LABELS,
	UNABLE_TO_VERIFY_REASONS,
	type IdentityVerification,
	type InspectionArrangement,
	type InspectionDenialReason,
	type InspectionNature,
	type InspectionOutcome,
	type NotarialRecordRequestDetail,
	type ReproductionApprovedItem,
	type ReproductionReleaseMode,
	type RequestAssessment,
	type UnableToVerifyReason,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { TextField } from "@/features/signed/components/request-ctc-dialog"

import {
	useNotarialReviewActionMutation,
	type NotarialReviewActionName,
} from "../api/notarial-record-requests.hooks"
import { enpReviewPanel, formatPhp } from "../lib/notarial-review-steps"
import {
	EnpInspectionFulfilment,
	EnpInspectionReleaseSchedule,
	EnpReproductionRelease,
} from "./notarial-fulfilment-panels"
import { ChoiceField, ReviewSection } from "./notarial-review-fields"
import { CheckList } from "./request-inspection-dialog"

type Request = NotarialRecordRequestDetail

function useAction(action: NotarialReviewActionName, success: string) {
	const mutation = useNotarialReviewActionMutation(action)
	const run = React.useCallback(
		async (input: { id: string } & Record<string, unknown>) => {
			try {
				await mutation.mutateAsync(input)
				toast.success(success)
				return true
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "That did not go through. Try again."))
				return false
			}
		},
		[mutation, success]
	)
	return { run, pending: mutation.isPending }
}

/** RON-146: the ENP-use-only block printed on the ENP's copy of the request. */
function EnpUseOnlyForm({ request, readOnly }: { request: Request; readOnly: boolean }) {
	const saved = request.review.enpUseOnly
	const [identity, setIdentity] = React.useState<IdentityVerification | null>(
		saved?.identityVerification ?? null
	)
	const [assessment, setAssessment] = React.useState<RequestAssessment | null>(
		saved?.requestAssessment ?? null
	)
	const [arrangement, setArrangement] = React.useState<InspectionArrangement | null>(
		saved?.confirmedArrangement ?? null
	)
	const [appointment, setAppointment] = React.useState(saved?.confirmedAppointment ?? "")
	const [outcome, setOutcome] = React.useState<InspectionOutcome | null>(
		saved?.inspectionOutcome ?? null
	)
	const [remarks, setRemarks] = React.useState(saved?.remarks ?? "")
	const save = useAction("saveEnpUseOnly", "ENP-use-only details saved.")
	const inspection = request.kind === "inspection"

	return (
		<ReviewSection
			title="For ENP use only"
			description="Printed on your copy of the request. The principal's copy leaves this blank."
		>
			<div className="grid gap-3 sm:grid-cols-2">
				<ChoiceField
					id="enp-identity"
					label="Identity verification"
					options={IDENTITY_VERIFICATION_OPTIONS}
					labels={IDENTITY_VERIFICATION_LABELS}
					value={identity}
					onChange={setIdentity}
					disabled={readOnly}
				/>
				{inspection ? (
					<>
						<ChoiceField
							id="enp-assessment"
							label="Assessment of request"
							options={REQUEST_ASSESSMENT_OPTIONS}
							labels={REQUEST_ASSESSMENT_LABELS}
							value={assessment}
							onChange={setAssessment}
							disabled={readOnly}
						/>
						<ChoiceField
							id="enp-arrangement"
							label="Confirmed inspection arrangement"
							options={INSPECTION_ARRANGEMENTS}
							labels={CONFIRMED_ARRANGEMENT_LABELS}
							value={arrangement}
							onChange={setArrangement}
							disabled={readOnly}
						/>
						<TextField
							id="enp-appointment"
							label="Confirmed date and time"
							value={appointment}
							onChange={setAppointment}
							readOnly={readOnly}
						/>
						<ChoiceField
							id="enp-outcome"
							label="Inspection outcome"
							options={INSPECTION_OUTCOMES}
							labels={INSPECTION_OUTCOME_LABELS}
							value={outcome}
							onChange={setOutcome}
							disabled={readOnly}
						/>
					</>
				) : null}
			</div>
			<TextField
				id="enp-remarks"
				label="Remarks"
				value={remarks}
				onChange={setRemarks}
				multiline
				readOnly={readOnly}
			/>
			{readOnly ? null : (
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={save.pending}
					onClick={() =>
						void save.run({
							id: request.id,
							identityVerification: identity,
							requestAssessment: inspection ? assessment : null,
							confirmedArrangement: inspection ? arrangement : null,
							confirmedAppointment: inspection ? appointment : "",
							inspectionOutcome: inspection ? outcome : null,
							remarks,
						})
					}
				>
					{save.pending ? "Saving…" : "Save ENP-use-only details"}
				</Button>
			)}
		</ReviewSection>
	)
}

function InspectionReview({ request }: { request: Request }) {
	const [missing, setMissing] = React.useState("")
	const [method, setMethod] = React.useState<InspectionArrangement | null>(null)
	const [date, setDate] = React.useState("")
	const [time, setTime] = React.useState("")
	const [venue, setVenue] = React.useState("")
	const [representative, setRepresentative] = React.useState("")
	const [nature, setNature] = React.useState<InspectionNature[]>([])
	const [authorizedCopy, setAuthorizedCopy] = React.useState(false)
	const [additionalDocuments, setAdditionalDocuments] = React.useState("")
	const [reasons, setReasons] = React.useState<InspectionDenialReason[]>([])
	const [reasonOther, setReasonOther] = React.useState("")
	const [explanation, setExplanation] = React.useState("")
	const [reconsideration, setReconsideration] = React.useState("")
	const requirements = useAction("requestRequirements", "The principal was asked for requirements.")
	const approve = useAction("approveInspection", "Inspection approved. The notice was sent.")
	const decline = useAction("declineInspection", "Inspection declined. The notice was sent.")
	const busy = requirements.pending || approve.pending || decline.pending
	const waiting = request.status === "pending_requirements"

	return (
		<>
			{waiting ? null : (
				<ReviewSection
					title="Pending additional requirements"
					description="Tell the principal what is missing. The request waits for their answer."
				>
					<TextField
						id="ins-missing"
						label="What is missing"
						value={missing}
						onChange={setMissing}
						multiline
					/>
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={busy || !missing.trim()}
						onClick={() => void requirements.run({ id: request.id, missing })}
					>
						Ask for requirements
					</Button>
				</ReviewSection>
			)}
			<ReviewSection title="Approve and schedule" description="Sends the Notice of Approval.">
				<div className="grid gap-3 sm:grid-cols-2">
					<ChoiceField
						id="ins-method"
						label="Inspection method"
						options={INSPECTION_ARRANGEMENTS}
						labels={INSPECTION_METHOD_LABELS}
						value={method}
						onChange={setMethod}
					/>
					<TextField id="ins-date" label="Date" value={date} onChange={setDate} />
					<TextField id="ins-time" label="Time" value={time} onChange={setTime} />
					<TextField
						id="ins-rep"
						label="Authorized representative (if any)"
						value={representative}
						onChange={setRepresentative}
					/>
				</div>
				<TextField
					id="ins-venue"
					label="Venue or virtual meeting details"
					value={venue}
					onChange={setVenue}
					multiline
				/>
				<p className="text-xs font-medium">Approved for</p>
				<CheckList
					idPrefix="ins-nature"
					options={INSPECTION_NATURE_OPTIONS}
					labels={INSPECTION_NATURE_LABELS}
					selected={nature}
					onChange={setNature}
				/>
				<label htmlFor="ins-copy" className="flex items-center gap-2 text-xs">
					<Checkbox
						id="ins-copy"
						checked={authorizedCopy}
						onCheckedChange={v => setAuthorizedCopy(Boolean(v))}
					/>
					An authorized copy may be issued
				</label>
				<TextField
					id="ins-docs"
					label="Documents to bring (optional)"
					value={additionalDocuments}
					onChange={setAdditionalDocuments}
				/>
				<Button
					type="button"
					size="sm"
					disabled={busy}
					onClick={() =>
						void approve.run({
							id: request.id,
							method: method ?? undefined,
							date,
							time,
							venueOrMeeting: venue,
							authorizedRepresentative: representative,
							approvedNature: nature,
							authorizedCopy,
							additionalDocuments,
						})
					}
				>
					Approve inspection
				</Button>
			</ReviewSection>
			<ReviewSection title="Decline" description="Sends the Notice of Denial.">
				<CheckList
					idPrefix="ins-deny"
					options={INSPECTION_DENIAL_REASONS}
					labels={INSPECTION_DENIAL_REASON_LABELS}
					selected={reasons}
					onChange={setReasons}
				/>
				{reasons.includes("other") ? (
					<TextField
						id="ins-deny-other"
						label="Other reason"
						value={reasonOther}
						onChange={setReasonOther}
					/>
				) : null}
				<TextField
					id="ins-deny-explanation"
					label="Explanation of the decision"
					value={explanation}
					onChange={setExplanation}
					multiline
				/>
				<TextField
					id="ins-deny-recon"
					label="Reconsideration (optional)"
					value={reconsideration}
					onChange={setReconsideration}
				/>
				<Button
					type="button"
					size="sm"
					variant="destructive"
					disabled={busy}
					onClick={() =>
						void decline.run({
							id: request.id,
							reasons,
							reasonOther,
							explanation,
							reconsideration,
						})
					}
				>
					Decline inspection
				</Button>
			</ReviewSection>
		</>
	)
}

function ReproductionAccept({ request }: { request: Request }) {
	const [reason, setReason] = React.useState("")
	const accept = useAction("acceptReproduction", "Accepted. 1 Qredit was charged.")
	const reject = useAction("returnReproduction", "The request was returned.")
	const busy = accept.pending || reject.pending
	return (
		<ReviewSection
			title="Accept or return"
			description="Accepting charges 1 Qredit to you and sends the Acknowledgment. Returning costs nothing."
		>
			<Button
				type="button"
				size="sm"
				disabled={busy}
				onClick={() => void accept.run({ id: request.id })}
			>
				{accept.pending ? "Accepting…" : "Accept (1 Qredit)"}
			</Button>
			<TextField
				id="rep-return-reason"
				label="Reason for returning"
				value={reason}
				onChange={setReason}
			/>
			<Button
				type="button"
				size="sm"
				variant="outline"
				disabled={busy || !reason.trim()}
				onClick={() => void reject.run({ id: request.id, reason })}
			>
				Return request
			</Button>
		</ReviewSection>
	)
}

function FeeQuote({ request }: { request: Request }) {
	const [fee, setFee] = React.useState("")
	const [notes, setNotes] = React.useState("")
	const [instructions, setInstructions] = React.useState("")
	const send = useAction("sendFeeQuote", "The fee was sent to the principal.")
	const amount = Number(fee)
	const inspection = request.kind === "inspection"
	return (
		<ReviewSection
			title={inspection ? "Inspection fee (optional)" : "Reproduction fee"}
			description={
				inspection
					? "Set a fee before approving, or approve without one. The principal pays you directly and submits the reference and proof."
					: "The principal pays you directly and submits the reference and proof."
			}
		>
			<TextField id="rep-fee" label="Fee (PHP, whole pesos)" value={fee} onChange={setFee} />
			<TextField
				id="rep-fee-instructions"
				label="How to pay"
				value={instructions}
				onChange={setInstructions}
				multiline
				placeholder="Bank or e-wallet details and what reference to use"
			/>
			<TextField id="rep-fee-notes" label="Notes (optional)" value={notes} onChange={setNotes} />
			<Button
				type="button"
				size="sm"
				disabled={send.pending || !Number.isInteger(amount) || amount < 1}
				onClick={() =>
					void send.run({
						id: request.id,
						feePhp: amount,
						notes,
						paymentInstructions: instructions,
					})
				}
			>
				Send fee
			</Button>
		</ReviewSection>
	)
}

function ConfirmPayment({ request }: { request: Request }) {
	const fee = request.review.fee
	const confirm = useAction("confirmPayment", "Payment confirmed.")
	return (
		<ReviewSection title="Confirm payment">
			{fee ? (
				<p className="text-xs">
					{formatPhp(fee.feePhp)} · reference{" "}
					<span className="font-mono">{fee.paymentReference ?? "—"}</span>
				</p>
			) : null}
			<Button
				type="button"
				size="sm"
				disabled={confirm.pending}
				onClick={() => void confirm.run({ id: request.id })}
			>
				Confirm payment received
			</Button>
		</ReviewSection>
	)
}

function StartVerification({ request }: { request: Request }) {
	const start = useAction("startVerification", "Verification started.")
	return (
		<ReviewSection title="Verify the record">
			<Button
				type="button"
				size="sm"
				disabled={start.pending}
				onClick={() => void start.run({ id: request.id })}
			>
				Start verification
			</Button>
		</ReviewSection>
	)
}

function ReproductionDecision({ request }: { request: Request }) {
	const [items, setItems] = React.useState<ReproductionApprovedItem[]>([])
	const [releaseMode, setReleaseMode] = React.useState<ReproductionReleaseMode | null>(null)
	const [releaseOther, setReleaseOther] = React.useState("")
	const [reasons, setReasons] = React.useState<UnableToVerifyReason[]>([])
	const [reasonOther, setReasonOther] = React.useState("")
	const [info, setInfo] = React.useState("")
	const approve = useAction("approveReproduction", "Approved. The notice was sent.")
	const unable = useAction("unableToVerify", "The Notice of Unable to Verify was sent.")
	const busy = approve.pending || unable.pending
	return (
		<>
			<ReviewSection title="Approve reproduction" description="Sends the Notice of Approval.">
				<CheckList
					idPrefix="rep-items"
					options={REPRODUCTION_APPROVED_ITEMS}
					labels={REPRODUCTION_APPROVED_ITEM_LABELS}
					selected={items}
					onChange={setItems}
				/>
				<ChoiceField
					id="rep-release"
					label="Release instructions"
					options={REPRODUCTION_RELEASE_MODES}
					labels={REPRODUCTION_RELEASE_MODE_LABELS}
					value={releaseMode}
					onChange={setReleaseMode}
				/>
				{releaseMode === "other" ? (
					<TextField
						id="rep-release-other"
						label="Other arrangement"
						value={releaseOther}
						onChange={setReleaseOther}
					/>
				) : null}
				<Button
					type="button"
					size="sm"
					disabled={busy}
					onClick={() =>
						void approve.run({
							id: request.id,
							approvedItems: items,
							releaseMode: releaseMode ?? undefined,
							releaseOther,
						})
					}
				>
					Approve reproduction
				</Button>
			</ReviewSection>
			<ReviewSection
				title="Unable to verify"
				description="Asks the principal for more information."
			>
				<CheckList
					idPrefix="rep-unable"
					options={UNABLE_TO_VERIFY_REASONS}
					labels={UNABLE_TO_VERIFY_REASON_LABELS}
					selected={reasons}
					onChange={setReasons}
				/>
				{reasons.includes("other") ? (
					<TextField
						id="rep-unable-other"
						label="Other reason"
						value={reasonOther}
						onChange={setReasonOther}
					/>
				) : null}
				<TextField
					id="rep-unable-info"
					label="Additional information required"
					value={info}
					onChange={setInfo}
					multiline
				/>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={busy}
					onClick={() =>
						void unable.run({
							id: request.id,
							reasons,
							reasonOther,
							additionalInformation: info,
						})
					}
				>
					Send Notice of Unable to Verify
				</Button>
			</ReviewSection>
		</>
	)
}

/**
 * RON-146: the originating ENP's review tools. The ENP's secretary sees the same request
 * read-only (no decisions).
 */
export function NotarialEnpReviewPanel({
	request,
	secretaryCanAct = false,
}: {
	request: Request
	/** RON-160: an ENP Secretary covering this ENP may schedule and prepare the fee quote. */
	secretaryCanAct?: boolean
}) {
	const readOnly = request.viewerRole !== "enp"
	const secretaryActs = request.viewerRole === "secretary" && secretaryCanAct
	const panel = enpReviewPanel(request)
	return (
		<div className="space-y-3">
			{request.review.requirementsNote ? (
				<p className="text-xs">
					<span className="text-muted-foreground">Requirements asked: </span>
					{request.review.requirementsNote}
				</p>
			) : null}
			{request.review.principalResponses.length > 0 ? (
				<ReviewSection title="Principal's answers">
					<ul className="space-y-1 text-xs">
						{request.review.principalResponses.map((response, index) => (
							<li key={`${response.at}-${index}`}>
								{response.note}
								{response.fileObjectIds.length > 0
									? ` (${response.fileObjectIds.length} file(s))`
									: ""}
							</li>
						))}
					</ul>
				</ReviewSection>
			) : null}
			<EnpUseOnlyForm request={request} readOnly={readOnly} />
			{readOnly ? (
				<>
					<p className="text-muted-foreground text-xs">
						{secretaryActs
							? "You can schedule the inspection and prepare the fee quote. Only the notary who notarized this record can approve, decline, accept, confirm payment, record the outcome or sign."
							: "Only the notary who notarized this record can make decisions."}
					</p>
					{secretaryActs &&
					((panel === "inspection_review" &&
						(request.status === "received" || request.status === "under_review")) ||
						panel === "fee_quote") ? (
						<FeeQuote request={request} />
					) : null}
					{secretaryActs && panel === "inspection_fulfilment" ? (
						<EnpInspectionFulfilment request={request} secretary />
					) : null}
					{secretaryActs &&
					panel === "reproduction_release" &&
					request.review.fulfilment.releaseMode === "inspection" ? (
						<EnpInspectionReleaseSchedule request={request} />
					) : null}
				</>
			) : (
				<>
					{panel === "inspection_review" &&
					(request.status === "received" || request.status === "under_review") ? (
						<FeeQuote request={request} />
					) : null}
					{panel === "inspection_review" ? <InspectionReview request={request} /> : null}
					{panel === "reproduction_accept" ? <ReproductionAccept request={request} /> : null}
					{panel === "fee_quote" ? <FeeQuote request={request} /> : null}
					{panel === "confirm_payment" ? <ConfirmPayment request={request} /> : null}
					{panel === "start_verification" ? <StartVerification request={request} /> : null}
					{panel === "reproduction_decision" ? <ReproductionDecision request={request} /> : null}
					{panel === "inspection_fulfilment" ? <EnpInspectionFulfilment request={request} /> : null}
					{panel === "reproduction_release" ? <EnpReproductionRelease request={request} /> : null}
				</>
			)}
		</div>
	)
}
