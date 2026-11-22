"use client"

import * as React from "react"

import { notarialActRequiresUnsigned, PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH } from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { manilaDateTimeLocalToIso, manilaNowDateTimeLocal } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"
import { TakenSchedulesForDay } from "@/features/appointments/components/taken-schedules-for-day"
import { CopyRequestVerificationFormDialog } from "@/features/legal-templates/components/copy-request-verification-form-dialog"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

import type { WizardNotarizationType } from "../lib/constants"
import {
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	copyRequestLetterError,
	notarizationDocumentDetailsFieldErrors,
	notarizationDocumentTypeOptionsFor,
	validateNotarizationAppointment,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
import {
	CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS,
	CLIENT_JURAT_UNSIGNED_TITLE,
	JuratUnsignedReminder,
} from "./jurat-unsigned-reminder"
import { NotarialCategoryField } from "./notarial-category-field"

export interface NotarizationDetailsDocument {
	fileObjectId: string
	displayName: string | null
}

export const EMPTY_NOTARIZATION_DOCUMENT_DETAILS: NotarizationDocumentDetails = {
	purposeOfNotarization: "",
	documentTypeSelection: "",
	customDocumentType: "",
	notarizationType: "acknowledgment",
}

interface NotarizationRequestDetailsStepProps {
	documents: NotarizationDetailsDocument[]
	detailsByFile: Record<string, NotarizationDocumentDetails>
	onDocumentChange: (fileObjectId: string, value: NotarizationDocumentDetails) => void
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	notarizationType: WizardNotarizationType
	disabled?: boolean
	/** Show field errors even before the client has typed in the field. */
	showErrors?: boolean
	/** Prefills the Copy Request letter when Certified True Copy is selected. */
	enpName?: string | null
}

/** Purpose and document type for one document (FEAT-030/031). */
export function NotarizationDocumentInfoFields({
	idPrefix,
	value,
	onChange,
	notarizationType,
	disabled = false,
	showErrors = false,
	/** Prefills the Copy Request letter when the booking already has an ENP. */
	enpName,
	guideKey,
	holdPurposeError = false,
}: {
	/** Guided upload: anchor prefix (`d0`) for this document's fields. */
	guideKey?: string
	/** Guided upload: keep "This field is required." hidden until the client leaves or confirms the field. */
	holdPurposeError?: boolean
	idPrefix: string
	value: NotarizationDocumentDetails
	onChange: (value: NotarizationDocumentDetails) => void
	notarizationType: WizardNotarizationType
	disabled?: boolean
	showErrors?: boolean
	enpName?: string | null
}) {
	const fieldErrors = notarizationDocumentDetailsFieldErrors(value)
	const mustBeUnsigned = notarialActRequiresUnsigned(value.notarizationType)
	const started =
		value.purposeOfNotarization.trim().length > 0 || value.documentTypeSelection.length > 0
	const showFieldErrors = showErrors || started
	const documentTypeError = showFieldErrors ? fieldErrors.documentTypeSelection : undefined
	const customDocumentTypeError = showFieldErrors ? fieldErrors.customDocumentType : undefined
	const [purposeAttempted, setPurposeAttempted] = React.useState(false)
	const purposeHeld = holdPurposeError && !showErrors && !purposeAttempted
	const purposeError =
		showFieldErrors && !purposeHeld ? fieldErrors.purposeOfNotarization : undefined
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	const isCopyRequest = value.notarizationType === "copy_certification"
	const [copyFormOpen, setCopyFormOpen] = React.useState(false)
	// RON-127: the letter lives on the document's details so it is validated and submitted.
	const copyFormData: CopyRequestVerificationData = value.copyRequest ?? {
		...defaultCopyRequestVerification,
		enpName: enpName?.trim() ?? "",
	}
	const setCopyFormData = (next: CopyRequestVerificationData) =>
		onChange({ ...value, copyRequest: next })
	const copyRequestError = isCopyRequest && showErrors ? copyRequestLetterError(value) : null

	React.useEffect(() => {
		if (!isCopyRequest) setCopyFormOpen(false)
	}, [isCopyRequest])

	return (
		<div className="space-y-4">
			<NotarialCategoryField
				idPrefix={`${idPrefix}notarial`}
				value={value.notarizationType}
				onChange={nextType => onChange({ ...value, notarizationType: nextType })}
				disabled={disabled}
				guideAnchor={anchor("act")}
			/>
			<div className="space-y-1.5" data-guide-field={anchor("doc-type")}>
				<Label htmlFor={`${idPrefix}document-type`}>Select Document Type</Label>
				<p className="text-muted-foreground text-xs">
					Select the document type that closely matches your document. If you cannot find a
					suitable match, choose &ldquo;Other&rdquo; and enter the document name.
				</p>
				<DocumentInstrumentSelect
					id={`${idPrefix}document-type`}
					label=""
					selected={value.documentTypeSelection}
					customTitle={value.customDocumentType}
					onSelectedChange={documentTypeSelection => onChange({ ...value, documentTypeSelection })}
					onCustomTitleChange={customDocumentType => onChange({ ...value, customDocumentType })}
					disabled={disabled}
					options={notarizationDocumentTypeOptionsFor(value.documentTypeSelection)}
					otherValue={NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE}
					otherMaxLength={PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH}
					placeholder={`Select document type${value.notarizationType === "jurat" || notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
					otherDescription="The notary sees this name when reviewing your request."
					error={documentTypeError}
					customTitleError={customDocumentTypeError}
				/>
				{mustBeUnsigned ? (
					<JuratUnsignedReminder title={CLIENT_JURAT_UNSIGNED_TITLE}>
						{CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS}
					</JuratUnsignedReminder>
				) : null}
			</div>
			{isCopyRequest ? (
				<div className="bg-muted/40 space-y-2 rounded-lg border px-3 py-3">
					<p className="text-muted-foreground text-xs leading-relaxed">
						You should already have uploaded the notarized document. Fill out this Copy Request
						letter and e-sign it — the preview updates as you type — then submit as usual.
					</p>
					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							variant="secondary"
							disabled={disabled}
							onClick={() => setCopyFormOpen(true)}
						>
							{copyFormData.signature ? "Edit Form" : "Fill out Form"}
						</Button>
						{copyFormData.signature ? (
							<span className="text-xs text-green-700 dark:text-green-400" role="status">
								Signed
							</span>
						) : null}
					</div>
					{copyRequestError ? (
						<p className="text-destructive text-xs" role="alert">
							{copyRequestError}
						</p>
					) : null}
				</div>
			) : null}
			<CopyRequestVerificationFormDialog
				open={isCopyRequest && copyFormOpen}
				onOpenChange={setCopyFormOpen}
				value={copyFormData}
				onChange={setCopyFormData}
			/>
			<div className="space-y-1.5" data-guide-field={anchor("purpose")}>
				<Label htmlFor={`${idPrefix}purpose`}>Purpose of notarization or notarial request</Label>
				<Input
					id={`${idPrefix}purpose`}
					value={value.purposeOfNotarization}
					onChange={event => onChange({ ...value, purposeOfNotarization: event.target.value })}
					onBlur={() => setPurposeAttempted(true)}
					onKeyDown={event => {
						if (event.key === "Enter") setPurposeAttempted(true)
					}}
					disabled={disabled}
					placeholder="Why do you need this document notarized or this notarial request?"
					aria-invalid={purposeError ? true : undefined}
					aria-describedby={
						[`${idPrefix}purpose-helper`, purposeError ? `${idPrefix}purpose-error` : null]
							.filter(Boolean)
							.join(" ") || undefined
					}
				/>
				
				{purposeError ? (
					<p
						id={`${idPrefix}purpose-error`}
						className="text-destructive text-xs font-medium"
						role="alert"
					>
						{purposeError}
					</p>
				) : null}
			</div>
		</div>
	)
}

/** One appointment time for the whole request. */
export function NotarizationAppointmentCard({
	scheduledNotarizationAt,
	onScheduleChange,
	disabled = false,
	showErrors = false,
	scheduleError = null,
	enpId = null,
	inviteToken = null,
	sessionMode = null,
	holdMinutes,
}: {
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	disabled?: boolean
	showErrors?: boolean
	/** Server slot conflict (e.g. CONSULTATION_SLOT_TAKEN_MESSAGE) after submit. */
	scheduleError?: string | null
	/**
	 * Locked ENP for Taken on this day. Invite token optional (QR); directory /
	 * Book Notarization lock uses enpId alone.
	 */
	enpId?: string | null
	inviteToken?: string | null
	sessionMode?: "remote" | "in_person" | "hybrid" | null
	holdMinutes?: number
}) {
	const appointmentValidation = validateNotarizationAppointment(scheduledNotarizationAt)
	const appointmentStarted = scheduledNotarizationAt.trim().length > 0
	const validationError =
		(showErrors || appointmentStarted) && !appointmentValidation.valid
			? appointmentValidation.errors[0]
			: undefined
	const conflictError = scheduleError?.trim() || undefined
	const appointmentError = conflictError ?? validationError
	const scheduledAtIso = manilaDateTimeLocalToIso(scheduledNotarizationAt)
	const showTakenSchedules = Boolean(enpId?.trim())
	return (
		<Card data-guide-field="appointment">
			<CardHeader>
				<CardTitle
					className={cn(conflictError ? "text-destructive" : undefined)}
				>
					Preferred notarization appointment
				</CardTitle>
				<CardDescription>One appointment time for every document in this request.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-1.5">
				<Label htmlFor="upload-notarization-schedule">Appointment time (PHT)</Label>
				<Input
					id="upload-notarization-schedule"
					type="datetime-local"
					min={manilaNowDateTimeLocal()}
					value={scheduledNotarizationAt}
					onChange={event => onScheduleChange(event.target.value)}
					disabled={disabled}
					aria-invalid={appointmentError ? true : undefined}
					aria-describedby={
						[
							"upload-notarization-schedule-helper",
							appointmentError ? "upload-notarization-schedule-error" : null,
						]
							.filter(Boolean)
							.join(" ") || undefined
					}
					className={cn(
						conflictError && "border-destructive focus-visible:ring-destructive/30"
					)}
				/>
				<p id="upload-notarization-schedule-helper" className="text-muted-foreground text-xs">
					This is the appointment time, not the date the document was signed.
				</p>
				{appointmentError ? (
					<p
						id="upload-notarization-schedule-error"
						className="text-destructive text-xs font-medium"
						role="alert"
					>
						{appointmentError}
					</p>
				) : null}
				{showTakenSchedules ? (
					<TakenSchedulesForDay
						scheduledAt={scheduledAtIso}
						enpId={enpId}
						inviteToken={inviteToken}
						sessionMode={sessionMode}
						holdMinutes={holdMinutes}
					/>
				) : null}
			</CardContent>
		</Card>
	)
}

export function NotarizationRequestDetailsStep({
	documents,
	detailsByFile,
	onDocumentChange,
	scheduledNotarizationAt,
	onScheduleChange,
	notarizationType,
	disabled = false,
	showErrors = false,
	enpName,
}: NotarizationRequestDetailsStepProps) {
	return (
		<div className="space-y-4">
			{documents.map((document, index) => {
				const value = detailsByFile[document.fileObjectId] ?? EMPTY_NOTARIZATION_DOCUMENT_DETAILS
				const documentName = document.displayName?.trim() || `Document ${index + 1}`
				return (
					<Card key={document.fileObjectId}>
						<CardHeader>
							<CardTitle className="truncate" title={documentName}>
								{documentName}
							</CardTitle>
							<CardDescription>
								These details help the notary understand this document and are separate from the
								signing date.
							</CardDescription>
						</CardHeader>
						<CardContent>
							<NotarizationDocumentInfoFields
								idPrefix={`upload-doc-${index}-`}
								value={value}
								onChange={next => onDocumentChange(document.fileObjectId, next)}
								notarizationType={notarizationType}
								disabled={disabled}
								showErrors={showErrors}
								enpName={enpName}
							/>
						</CardContent>
					</Card>
				)
			})}
			<NotarizationAppointmentCard
				scheduledNotarizationAt={scheduledNotarizationAt}
				onScheduleChange={onScheduleChange}
				disabled={disabled}
				showErrors={showErrors}
			/>
		</div>
	)
}
