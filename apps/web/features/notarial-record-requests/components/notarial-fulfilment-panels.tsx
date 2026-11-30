"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	IDENTITY_VERIFICATION_LABELS,
	IDENTITY_VERIFICATION_OPTIONS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_METHOD_LABELS,
	INSPECTION_NATURE_LABELS,
	INSPECTION_OUTCOME_LABELS,
	INSPECTION_OUTCOMES,
	REPRODUCTION_APPROVED_ITEM_LABELS,
	REPRODUCTION_RELEASE_COPY_ITEMS,
	REPRODUCTION_RELEASE_MODE_LABELS,
	type IdentityVerification,
	type InspectionArrangement,
	type InspectionOutcome,
	type NotarialRecordRequestDetail,
	type ReproductionApprovedItem,
	type ReproductionReleaseCopyItem,
} from "@repo/contracts"
import { SignaturePad, type SignaturePadRef } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
} from "@/features/appointments/lib/open-notarized-pdf"
import { TextField } from "@/features/signed/components/request-ctc-dialog"
import { env } from "@/env"

import {
	downloadNotarialReleaseCopy,
	useNotarialReviewActionMutation,
	type NotarialReviewActionName,
} from "../api/notarial-record-requests.hooks"
import { InspectionMeetingJoinButton } from "./inspection-meeting-room"
import { ChoiceField, ReviewSection } from "./notarial-review-fields"

type Request = NotarialRecordRequestDetail

function formatWhen(iso: string | null): string {
	if (!iso) return ""
	const d = new Date(iso)
	return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-PH", { timeZone: "Asia/Manila" })
}

function useRun(action: NotarialReviewActionName, success: string) {
	const mutation = useNotarialReviewActionMutation(action)
	async function run(input: { id: string } & Record<string, unknown>): Promise<boolean> {
		try {
			await mutation.mutateAsync(input)
			toast.success(success)
			return true
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "That did not go through. Try again."))
			return false
		}
	}
	return { run, pending: mutation.isPending }
}

/** RON-147: the schedule from the Notice of Approval, shown to both sides. */
export function InspectionScheduleSummary({ request }: { request: Request }) {
	const { schedule, approvedNature, authorizedCopy } = request.review.fulfilment
	if (!schedule) return null
	return (
		<div className="space-y-1 text-xs">
			<p className="text-sm font-semibold">
				{schedule.rescheduled ? "Updated inspection schedule" : "Inspection schedule"}
			</p>
			<p>
				{schedule.method ? `${INSPECTION_METHOD_LABELS[schedule.method]} · ` : ""}
				{schedule.date} {schedule.time}
			</p>
			<p className="whitespace-pre-wrap">{schedule.venueOrMeeting}</p>
			{schedule.authorizedRepresentative ? (
				<p>Authorized representative: {schedule.authorizedRepresentative}</p>
			) : null}
			{schedule.additionalDocuments ? <p>Bring: {schedule.additionalDocuments}</p> : null}
			{approvedNature.length > 0 ? (
				<p>Approved for: {approvedNature.map(n => INSPECTION_NATURE_LABELS[n]).join(", ")}</p>
			) : null}
			<p className="text-muted-foreground">
				Access is limited to the approved entry. Photos, screenshots, recording or copying only
				{authorizedCopy
					? " as authorized by the notary."
					: " if the notary allows it (not authorized)."}
			</p>
		</div>
	)
}

// ── principal ────────────────────────────────────────────────────────────────────────────

/** RON-147: confirm attendance, then e-sign the separate, dated ENB entry for the inspection. */
export function PrincipalInspectionSection({ request }: { request: Request }) {
	const f = request.review.fulfilment
	const confirm = useRun("confirmAttendance", "Attendance confirmed. The notary was told.")
	const sign = useRun("signInspectionEntry", "Inspection entry signed.")
	const padRef = React.useRef<SignaturePadRef>(null)
	const [hasSignature, setHasSignature] = React.useState(false)
	const [acknowledged, setAcknowledged] = React.useState(false)
	// RON-161: also a reproduction made available for inspection.
	if (request.status !== "approved_scheduled") return null

	async function submitEntry() {
		const imageDataUrl = padRef.current?.getSignatureData()
		const type = padRef.current?.getSignatureType()
		if (!imageDataUrl || !type || type === "default") {
			toast.error("Draw, type or upload your signature first.")
			return
		}
		await sign.run({ id: request.id, signatureImageDataUrl: imageDataUrl, acknowledged })
	}

	return (
		<ReviewSection title="Your inspection">
			<InspectionScheduleSummary request={request} />
			<InspectionMeetingJoinButton requestId={request.id} method={f.schedule?.method} />
			{f.attendanceConfirmedAt ? (
				<p className="text-xs">Attendance confirmed {formatWhen(f.attendanceConfirmedAt)}.</p>
			) : (
				<>
					<p className="text-muted-foreground text-xs">
						Failure to attend may require a new request.
					</p>
					<Button
						type="button"
						size="sm"
						disabled={confirm.pending}
						onClick={() => void confirm.run({ id: request.id })}
					>
						{confirm.pending ? "Confirming…" : "Confirm attendance"}
					</Button>
				</>
			)}
			{f.inspectionEntrySignedAt ? (
				<p className="text-xs">
					Inspection entry signed in the ENB {formatWhen(f.inspectionEntrySignedAt)}.
				</p>
			) : f.attendanceConfirmedAt ? (
				<div className="space-y-2">
					<p className="text-xs font-medium">At the end of the inspection: sign the ENB entry</p>
					<p className="text-muted-foreground text-xs">
						This is a separate, dated entry for this inspection. The original ENB entry is not
						changed.
					</p>
					<SignaturePad ref={padRef} onSignatureChange={setHasSignature} />
					<label htmlFor="entry-ack" className="flex items-start gap-2 text-xs">
						<Checkbox
							id="entry-ack"
							checked={acknowledged}
							onCheckedChange={v => setAcknowledged(Boolean(v))}
						/>
						I inspected only the approved entry, under the notary&apos;s supervision.
					</label>
					<Button
						type="button"
						size="sm"
						disabled={sign.pending || !hasSignature || !acknowledged}
						onClick={() => void submitEntry()}
					>
						{sign.pending ? "Signing…" : "Sign inspection entry"}
					</Button>
				</div>
			) : null}
		</ReviewSection>
	)
}

/** RON-147: the released copy (approved items only) or the release instructions. */
export function PrincipalReleaseSection({ request }: { request: Request }) {
	const f = request.review.fulfilment
	const [busy, setBusy] = React.useState<ReproductionApprovedItem | null>(null)
	if (request.kind !== "reproduction" || request.status !== "released") return null
	const electronic = f.releaseMode === "electronic"

	async function download(item: ReproductionApprovedItem) {
		setBusy(item)
		try {
			if (item === "notarial_record_copy") {
				if (!request.appointmentId) throw new Error("The record is unavailable")
				const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
				await downloadNotarizedPdfFromApiUrl(
					`${apiBase}/v1/sessions/meetings/${request.appointmentId}/documents/${request.documentFileId}/notarized-pdf?download=1`,
					`${request.referenceNo}-notarial-record-copy.pdf`,
					{ bypassCache: true, maxAttempts: 1, timeoutMs: 45_000 }
				)
			} else {
				await downloadNotarialReleaseCopy(request.id, item as ReproductionReleaseCopyItem)
			}
		} catch (e) {
			if (item === "notarial_record_copy") notifyNotarizedPdfOpenFailure(e)
			else toast.error(getOrpcMutationErrorMessage(e, "Could not download the copy."))
		} finally {
			setBusy(null)
		}
	}

	return (
		<ReviewSection
			title="Released copy"
			description={`${f.releaseMode ? REPRODUCTION_RELEASE_MODE_LABELS[f.releaseMode] : "Released"}${f.releasedAt ? ` · ${formatWhen(f.releasedAt)}` : ""}`}
		>
			{electronic ? (
				<div className="flex flex-wrap gap-2">
					{f.approvedItems
						.filter(
							item =>
								item === "notarial_record_copy" ||
								(REPRODUCTION_RELEASE_COPY_ITEMS as readonly string[]).includes(item)
						)
						.map(item => (
							<Button
								key={item}
								type="button"
								size="sm"
								variant="outline"
								disabled={busy !== null}
								onClick={() => void download(item)}
							>
								{busy === item ? "Preparing…" : REPRODUCTION_APPROVED_ITEM_LABELS[item]}
							</Button>
						))}
				</div>
			) : null}
			{f.releaseInstructions ? (
				<p className="whitespace-pre-wrap text-xs">{f.releaseInstructions}</p>
			) : null}
			<p className="text-muted-foreground text-xs">
				A reproduction is not a certified true copy. For a certified true copy, use Request CTC.
			</p>
		</ReviewSection>
	)
}

// ── ENP ──────────────────────────────────────────────────────────────────────────────────

/** RON-147: attendance, reschedule, no-show, and the outcome for a scheduled inspection. */
export function EnpInspectionFulfilment({
	request,
	secretary = false,
}: {
	request: Request
	/** RON-160: the ENP Secretary may reschedule; the outcome and no-show stay with the ENP. */
	secretary?: boolean
}) {
	const f = request.review.fulfilment
	const saved = request.review.enpUseOnly
	const [method, setMethod] = React.useState<InspectionArrangement | null>(
		f.schedule?.method ?? null
	)
	const [date, setDate] = React.useState(f.schedule?.date ?? "")
	const [time, setTime] = React.useState(f.schedule?.time ?? "")
	const [venue, setVenue] = React.useState(f.schedule?.venueOrMeeting ?? "")
	const [identity, setIdentity] = React.useState<IdentityVerification | null>(
		saved?.identityVerification ?? null
	)
	const [outcome, setOutcome] = React.useState<InspectionOutcome | null>(null)
	const [remarks, setRemarks] = React.useState("")
	const [signatureName, setSignatureName] = React.useState("")
	const [noShowNote, setNoShowNote] = React.useState("")
	const reschedule = useRun("rescheduleInspection", "Rescheduled. The updated notice was sent.")
	const noShow = useRun("markNoShow", "Marked as no-show.")
	const record = useRun("recordInspectionOutcome", "Outcome recorded.")
	const busy = reschedule.pending || noShow.pending || record.pending

	return (
		<>
			<ReviewSection title="Scheduled inspection">
				<InspectionScheduleSummary request={request} />
				{request.viewerRole === "enp" ? (
					<InspectionMeetingJoinButton requestId={request.id} method={f.schedule?.method} />
				) : null}
				<p className="text-xs">
					Attendance:{" "}
					{f.attendanceConfirmedAt
						? `confirmed ${formatWhen(f.attendanceConfirmedAt)}`
						: "not confirmed yet"}
				</p>
				<p className="text-xs">
					Inspection entry:{" "}
					{f.inspectionEntrySignedAt
						? `signed in the ENB ${formatWhen(f.inspectionEntrySignedAt)}`
						: "not signed yet (the requester signs at the end of the inspection)"}
				</p>
			</ReviewSection>
			{secretary ? null : (
			<ReviewSection
				title="Record the outcome"
				description="Completes the ENP-use-only block. Every outcome except Rescheduled closes the request."
			>
				<div className="grid gap-3 sm:grid-cols-2">
					<ChoiceField
						id="out-identity"
						label="Identity verification"
						options={IDENTITY_VERIFICATION_OPTIONS}
						labels={IDENTITY_VERIFICATION_LABELS}
						value={identity}
						onChange={setIdentity}
					/>
					<ChoiceField
						id="out-outcome"
						label="Inspection outcome"
						options={INSPECTION_OUTCOMES}
						labels={INSPECTION_OUTCOME_LABELS}
						value={outcome}
						onChange={setOutcome}
					/>
				</div>
				{outcome === "ctc_issued" ? (
					<p className="text-muted-foreground text-xs">
						A CTC is issued through the principal&apos;s Request CTC flow, not here.
					</p>
				) : null}
				<TextField
					id="out-remarks"
					label="Remarks"
					value={remarks}
					onChange={setRemarks}
					multiline
				/>
				<TextField
					id="out-signature"
					label="ENP signature (type your full name)"
					value={signatureName}
					onChange={setSignatureName}
				/>
				<Button
					type="button"
					size="sm"
					disabled={busy || !identity || !outcome || !signatureName.trim()}
					onClick={() =>
						void record.run({
							id: request.id,
							identityVerification: identity ?? undefined,
							outcome: outcome ?? undefined,
							remarks,
							enpSignatureName: signatureName,
						})
					}
				>
					Record outcome
				</Button>
			</ReviewSection>
			)}
			<ReviewSection title="Reschedule" description="Sends an updated Notice of Approval.">
				<div className="grid gap-3 sm:grid-cols-2">
					<ChoiceField
						id="res-method"
						label="Inspection method"
						options={INSPECTION_ARRANGEMENTS}
						labels={INSPECTION_METHOD_LABELS}
						value={method}
						onChange={setMethod}
					/>
					<TextField id="res-date" label="Date" value={date} onChange={setDate} />
					<TextField id="res-time" label="Time" value={time} onChange={setTime} />
				</div>
				<TextField
					id="res-venue"
					label="Venue or virtual meeting details"
					value={venue}
					onChange={setVenue}
					multiline
				/>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={busy}
					onClick={() =>
						void reschedule.run({
							id: request.id,
							method: method ?? undefined,
							date,
							time,
							venueOrMeeting: venue,
							authorizedRepresentative: f.schedule?.authorizedRepresentative ?? "",
							approvedNature: f.approvedNature,
							authorizedCopy: f.authorizedCopy,
							additionalDocuments: f.schedule?.additionalDocuments ?? "",
						})
					}
				>
					Reschedule
				</Button>
			</ReviewSection>
			{secretary ? null : (
			<ReviewSection title="No-show">
				<TextField
					id="noshow-note"
					label="Note (optional)"
					value={noShowNote}
					onChange={setNoShowNote}
				/>
				<Button
					type="button"
					size="sm"
					variant="destructive"
					disabled={busy}
					onClick={() => void noShow.run({ id: request.id, note: noShowNote })}
				>
					Mark as no-show
				</Button>
			</ReviewSection>
			)}
		</>
	)
}

/**
 * RON-161: a reproduction approved as "Made available for inspection" goes straight into
 * scheduling the inspection (the ENP or their ENP Secretary). This issues the Notice of Approval.
 */
export function EnpInspectionReleaseSchedule({ request }: { request: Request }) {
	const [method, setMethod] = React.useState<InspectionArrangement | null>(null)
	const [date, setDate] = React.useState("")
	const [time, setTime] = React.useState("")
	const [venue, setVenue] = React.useState("")
	const [representative, setRepresentative] = React.useState("")
	const [bring, setBring] = React.useState("")
	const [authorizedCopy, setAuthorizedCopy] = React.useState(false)
	const schedule = useRun(
		"scheduleInspectionRelease",
		"Inspection scheduled. The principal was sent the Notice of Approval."
	)
	const ready = Boolean(method && date.trim() && time.trim() && venue.trim())
	return (
		<ReviewSection
			title="Schedule the inspection"
			description="This copy is made available for inspection. Scheduling sends the principal the Notice of Approval; recording the outcome releases the request."
		>
			<div className="grid gap-3 sm:grid-cols-2">
				<ChoiceField
					id="rel-method"
					label="Inspection method"
					options={INSPECTION_ARRANGEMENTS}
					labels={INSPECTION_METHOD_LABELS}
					value={method}
					onChange={setMethod}
				/>
				<TextField id="rel-date" label="Date" value={date} onChange={setDate} />
				<TextField id="rel-time" label="Time" value={time} onChange={setTime} />
				<TextField
					id="rel-rep"
					label="Authorized representative (optional)"
					value={representative}
					onChange={setRepresentative}
				/>
			</div>
			<TextField
				id="rel-venue"
				label="Venue or virtual meeting details"
				value={venue}
				onChange={setVenue}
				multiline
			/>
			<TextField
				id="rel-bring"
				label="Documents to bring (optional)"
				value={bring}
				onChange={setBring}
			/>
			<label htmlFor="rel-copy" className="flex items-start gap-2 text-xs">
				<Checkbox
					id="rel-copy"
					checked={authorizedCopy}
					onCheckedChange={v => setAuthorizedCopy(Boolean(v))}
				/>
				Allow photos, screenshots or copying during the inspection.
			</label>
			<Button
				type="button"
				size="sm"
				disabled={schedule.pending || !ready}
				onClick={() =>
					void schedule.run({
						id: request.id,
						method: method ?? undefined,
						date,
						time,
						venueOrMeeting: venue,
						authorizedRepresentative: representative,
						approvedNature: [
							method === "virtual"
								? "virtual_inspection_reproduction"
								: "physical_inspection_reproduction",
						],
						authorizedCopy,
						additionalDocuments: bring,
					})
				}
			>
				{schedule.pending ? "Scheduling…" : "Schedule inspection"}
			</Button>
		</ReviewSection>
	)
}

/** RON-147: release the approved reproduction per the Notice of Approval. */
export function EnpReproductionRelease({ request }: { request: Request }) {
	const f = request.review.fulfilment
	if (f.releaseMode === "inspection") return <EnpInspectionReleaseSchedule request={request} />
	return <EnpPlainReproductionRelease request={request} />
}

function EnpPlainReproductionRelease({ request }: { request: Request }) {
	const f = request.review.fulfilment
	const [instructions, setInstructions] = React.useState(f.releaseInstructions)
	const release = useRun("releaseReproduction", "Released to the principal.")
	const electronic = f.releaseMode === "electronic"
	return (
		<ReviewSection
			title="Release"
			description={
				electronic
					? "The approved items become downloadable on the principal's request page, generated from the stored record."
					: "Write how and when the principal gets the reproduction."
			}
		>
			<p className="text-xs">
				{f.releaseMode ? REPRODUCTION_RELEASE_MODE_LABELS[f.releaseMode] : "—"} ·{" "}
				{f.approvedItems.map(item => REPRODUCTION_APPROVED_ITEM_LABELS[item]).join(", ")}
			</p>
			<TextField
				id="release-instructions"
				label={electronic ? "Note to the principal (optional)" : "Release instructions"}
				value={instructions}
				onChange={setInstructions}
				multiline
			/>
			<Button
				type="button"
				size="sm"
				disabled={release.pending || (!electronic && !instructions.trim())}
				onClick={() => void release.run({ id: request.id, instructions })}
			>
				{release.pending ? "Releasing…" : "Release reproduction"}
			</Button>
		</ReviewSection>
	)
}
