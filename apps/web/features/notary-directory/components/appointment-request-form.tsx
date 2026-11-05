"use client"

import * as React from "react"
import { toast } from "sonner"

import { EXPECTED_SESSION_SIGNER_COUNT_DEFAULT, type UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { DateTimePicker } from "@/core/components/ui/date-time-picker"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	isPastDateTimeLocal,
	manilaDateTimeLocalToIso,
	manilaNowDateTimeLocal,
	PAST_APPOINTMENT_ERROR,
} from "@/core/lib/manila-date-bounds"
import { useCreateAppointmentMutation } from "@/features/appointments/api/appointments.hooks"
import { ExpectedSessionSignerCountField } from "@/features/appointments/components/expected-session-signer-count-field"
import {
	RenRecordingPreferenceCheckbox,
	shouldNudgeRenRecordingPreference,
} from "@/features/appointments/components/ren-recording-preference-checkbox"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	DocumentsUploadStep,
	type UploadedDocument,
} from "@/features/document-review/components/documents-upload-step"
import { useEnpDocumentTypesForEnpQuery } from "@/features/enp-document-types/api/enp-document-types.hooks"
import { EnpDocumentTypeMultiSelect } from "@/features/enp-document-types/components/enp-document-type-multi-select"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import {
	createEmptyRequest,
	SESSION_MODES,
	type AppointmentRequest,
	type NotaryProfile,
	type SessionMode,
} from "../lib/fixtures"

interface AppointmentRequestFormProps {
	notary: NotaryProfile
	onCancel: () => void
	onSubmitted: () => void
}

function toApiSessionMode(mode: SessionMode): "remote" | "in_person" | "hybrid" {
	return mode === "in-person" ? "in_person" : mode
}

function resolveScheduledAt(date: string, time: string): string {
	// Date/time are optional in booking; default to the next full hour when omitted.
	if (date && time) {
		const iso = manilaDateTimeLocalToIso(`${date}T${time}`)
		if (iso) return iso
	}
	const fallback = new Date()
	fallback.setMinutes(0, 0, 0)
	fallback.setHours(fallback.getHours() + 1)
	return fallback.toISOString()
}

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object")
		return "Unable to book appointment right now. Please try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	const shape = error as { data?: { message?: unknown } }
	if (typeof shape.data?.message === "string" && shape.data.message.trim())
		return shape.data.message
	return "Unable to book appointment right now. Please try again."
}

export function AppointmentRequestForm({
	notary,
	onCancel,
	onSubmitted,
}: AppointmentRequestFormProps) {
	const [form, setForm] = React.useState<AppointmentRequest>(createEmptyRequest)
	const [selectedTypeIds, setSelectedTypeIds] = React.useState<string[]>([])
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [expectedSessionSignerCount, setExpectedSessionSignerCount] = React.useState<number>(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	)
	const [clientRecordingRequested, setClientRecordingRequested] = React.useState(false)
	const [clientAppearanceMode, setClientAppearanceMode] = React.useState<"in_person" | "remote">(
		"in_person"
	)
	const [highlightRecording, setHighlightRecording] = React.useState(false)
	const recordingNudgeShownRef = React.useRef(false)
	const recordingCheckboxRef = React.useRef<HTMLDivElement>(null)
	const createAppointment = useCreateAppointmentMutation()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const docTypesQ = useEnpDocumentTypesForEnpQuery(notary.id)

	function patch(updates: Partial<AppointmentRequest>) {
		setForm(prev => ({ ...prev, ...updates }))
	}
	const typeIds = selectedTypeIds.filter(Boolean)
	const isValid =
		form.title.trim() !== "" && form.mode !== "" && typeIds.length > 0 && uploadedDocs.length > 0

	const nowLocal = manilaNowDateTimeLocal()
	const pastSelection =
		Boolean(form.date && form.time) && isPastDateTimeLocal(`${form.date}T${form.time}`)

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!kycVerified || !isValid || createAppointment.isPending || docsUploading) return
		if (pastSelection) {
			toast.error(PAST_APPOINTMENT_ERROR)
			return
		}

		const mode = form.mode as SessionMode
		const title = form.title.trim()
		const apiSessionMode = toApiSessionMode(mode)

		if (
			shouldNudgeRenRecordingPreference({
				sessionMode: apiSessionMode,
				recordingRequested: clientRecordingRequested,
			}) &&
			!recordingNudgeShownRef.current
		) {
			recordingNudgeShownRef.current = true
			setHighlightRecording(true)
			recordingCheckboxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
			toast.message("Confirm whether you want this meeting recorded.")
			return
		}

		createAppointment.mutate(
			{
				enpId: notary.id,
				title,
				description: form.purposeNote.trim() || undefined,
				scheduledAt: resolveScheduledAt(form.date, form.time),
				durationMinutes: 60,
				/** Booking no longer collects act type; ENP sets act at document upload. */
				notarizationType: "acknowledgment",
				sessionMode: apiSessionMode,
				...(apiSessionMode === "hybrid" ? { clientAppearanceMode } : {}),
				clientRecordingRequested:
					apiSessionMode === "remote" || apiSessionMode === "hybrid"
						? clientRecordingRequested
						: false,
				documentTypeIds: typeIds,
				bookingDocuments: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
				})),
				expectedSessionSignerCount,
			},
			{
				onSuccess: () => onSubmitted(),
			}
		)
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading your profile…</p>
	}

	if (profile && !kycVerified) {
		return <ProfileKycRequiredCard profile={profile} context="booking" />
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-sm">
					Request Appointment — {notary.firstName} {notary.lastName}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="req-title">Title</Label>
							<Input
								id="req-title"
								placeholder="e.g. Affidavit, SPA, contract review"
								value={form.title}
								onChange={e => patch({ title: e.target.value })}
								autoComplete="off"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="req-mode">Session Mode</Label>
							<Select
								value={form.mode}
								onValueChange={v => {
									const next = v as SessionMode
									patch({ mode: next })
									const apiMode = toApiSessionMode(next)
									if (apiMode !== "remote" && apiMode !== "hybrid") {
										setClientRecordingRequested(false)
									}
									setHighlightRecording(false)
									recordingNudgeShownRef.current = false
								}}
							>
								<SelectTrigger id="req-mode" className="w-full">
									{form.mode ? (
										<SelectValue />
									) : (
										<span className="text-muted-foreground">Select session mode</span>
									)}
								</SelectTrigger>
								<SelectContent>
									{SESSION_MODES.filter(m => notary.availableModes.includes(m.value)).map(m => (
										<SelectItem key={m.value} value={m.value}>
											{m.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>

					{form.mode && toApiSessionMode(form.mode as SessionMode) === "hybrid" ? (
						<div className="space-y-1.5">
							<Label htmlFor="req-appearance">Your appearance</Label>
							<Select
								value={clientAppearanceMode}
								onValueChange={v => setClientAppearanceMode(v as "in_person" | "remote")}
							>
								<SelectTrigger id="req-appearance" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="in_person">I will appear in person</SelectItem>
									<SelectItem value="remote">I will appear on video</SelectItem>
								</SelectContent>
							</Select>
							<p className="text-muted-foreground text-xs leading-relaxed">
								{clientAppearanceMode === "remote"
									? "You join the hybrid session remotely while others may appear in person."
									: "You meet the notary at their office for this session."}
							</p>
						</div>
					) : null}

					{form.mode &&
					(toApiSessionMode(form.mode as SessionMode) === "remote" ||
						toApiSessionMode(form.mode as SessionMode) === "hybrid") ? (
						<RenRecordingPreferenceCheckbox
							id="appointment-client-recording"
							checked={clientRecordingRequested}
							onCheckedChange={checked => {
								setClientRecordingRequested(checked)
								if (checked) setHighlightRecording(false)
							}}
							disabled={createAppointment.isPending}
							highlighted={highlightRecording}
							containerRef={recordingCheckboxRef}
						/>
					) : null}

					<DateTimePicker
						id="req"
						date={form.date}
						time={form.time}
						onChange={next => patch(next)}
						minDate={nowLocal.slice(0, 10)}
						minTime={nowLocal.slice(11, 16)}
						dateLabel="Preferred Date"
						timeLabel="Preferred Time (PHT)"
					/>
					{pastSelection ? (
						<p className="text-destructive text-xs" role="alert">
							{PAST_APPOINTMENT_ERROR}
						</p>
					) : null}

					<div className="space-y-1.5">
						<Label htmlFor="req-purpose">Purpose / Notes</Label>
						<Textarea
							id="req-purpose"
							placeholder="Briefly describe the documents or purpose of this notarization…"
							value={form.purposeNote}
							onChange={e => patch({ purposeNote: e.target.value })}
							rows={3}
						/>
					</div>

					<EnpDocumentTypeMultiSelect
						label="Document type(s)"
						description={
							<p className="text-muted-foreground text-xs">
								Select at least one of the notary&apos;s priced document types.
							</p>
						}
						types={docTypesQ.data}
						isLoading={docTypesQ.isLoading}
						isError={docTypesQ.isError}
						emptyMessage="This notary is not accepting bookings yet."
						selectedIds={selectedTypeIds}
						onSelectedIdsChange={setSelectedTypeIds}
					/>

					<div className="space-y-1.5">
						<Label>Documents to notarize</Label>
						<DocumentsUploadStep
							notaryId={notary.id}
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
							showJuratUploadNotice
						/>
					</div>

					<ExpectedSessionSignerCountField
						value={expectedSessionSignerCount}
						onChange={setExpectedSessionSignerCount}
					/>

					{createAppointment.isError && (
						<p className="text-destructive text-xs">
							{mutationErrorMessage(createAppointment.error)}
						</p>
					)}

					<div className="flex justify-end gap-2 pt-2">
						<Button type="button" variant="outline" onClick={onCancel}>
							Cancel
						</Button>
						<Button
							type="submit"
							disabled={!kycVerified || !isValid || createAppointment.isPending || docsUploading}
						>
							{createAppointment.isPending
								? "Submitting..."
								: docsUploading
									? "Uploading..."
									: "Submit Request"}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	)
}
