"use client"

import * as React from "react"

import { documentTypeRequiresUnsigned, PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH } from "@repo/contracts"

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
import { manilaNowDateTimeLocal } from "@/core/lib/manila-date-bounds"
import { CopyRequestVerificationFormDialog } from "@/features/legal-templates/components/copy-request-verification-form-dialog"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

import type { WizardNotarizationType } from "../lib/constants"
import {
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	notarizationDocumentDetailsFieldErrors,
	notarizationDocumentTypeOptionsFor,
	notarizationDocumentTypeUnsignedInput,
	validateNotarizationAppointment,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
import { ClientSigningStatusInstructions } from "./client-signing-status-instructions"
import {
	CLIENT_JURAT_UNSIGNED_BODY,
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
}: {
	idPrefix: string
	value: NotarizationDocumentDetails
	onChange: (value: NotarizationDocumentDetails) => void
	notarizationType: WizardNotarizationType
	disabled?: boolean
	showErrors?: boolean
	enpName?: string | null
}) {
	const fieldErrors = notarizationDocumentDetailsFieldErrors(value)
	const mustBeUnsigned = documentTypeRequiresUnsigned(notarizationDocumentTypeUnsignedInput(value))
	const started =
		value.purposeOfNotarization.trim().length > 0 || value.documentTypeSelection.length > 0
	const showFieldErrors = showErrors || started
	const documentTypeError = showFieldErrors ? fieldErrors.documentTypeSelection : undefined
	const customDocumentTypeError = showFieldErrors ? fieldErrors.customDocumentType : undefined
	const purposeError = showFieldErrors ? fieldErrors.purposeOfNotarization : undefined
	const isCopyRequest = value.notarizationType === "copy_certification"
	const [copyFormOpen, setCopyFormOpen] = React.useState(false)
	const [copyFormData, setCopyFormData] = React.useState<CopyRequestVerificationData>(() => ({
		...defaultCopyRequestVerification,
		enpName: enpName?.trim() ?? "",
	}))

	React.useEffect(() => {
		const nextEnp = enpName?.trim() ?? ""
		if (!nextEnp) return
		setCopyFormData(current =>
			current.enpName.trim() ? current : { ...current, enpName: nextEnp }
		)
	}, [enpName])

	React.useEffect(() => {
		if (!isCopyRequest) setCopyFormOpen(false)
	}, [isCopyRequest])

	return (
		<div className="space-y-4">
			<div className="space-y-1.5">
				<Label htmlFor={`${idPrefix}document-type`}>Document type</Label>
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
				{value.documentTypeSelection !== NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE ? (
					<p className="text-muted-foreground text-xs">
						Choose the closest match. If your document is not listed, select Other and type its
						name.
					</p>
				) : null}
				{mustBeUnsigned ? (
					<JuratUnsignedReminder title={CLIENT_JURAT_UNSIGNED_TITLE}>
						{CLIENT_JURAT_UNSIGNED_BODY}
					</JuratUnsignedReminder>
				) : null}
				<ClientSigningStatusInstructions />
			</div>
			<NotarialCategoryField
				idPrefix={`${idPrefix}notarial`}
				value={value.notarizationType}
				onChange={nextType => onChange({ ...value, notarizationType: nextType })}
				disabled={disabled}
			/>
			{isCopyRequest ? (
				<div className="bg-muted/40 space-y-2 rounded-lg border px-3 py-3">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Prepare the Copy Request letter for verification of the electronic notarial commission
						and/or electronic notarization. The letter preview updates as you type.
					</p>
					<Button
						type="button"
						variant="secondary"
						disabled={disabled}
						onClick={() => setCopyFormOpen(true)}
					>
						Fill out Form
					</Button>
				</div>
			) : null}
			<CopyRequestVerificationFormDialog
				open={isCopyRequest && copyFormOpen}
				onOpenChange={setCopyFormOpen}
				value={copyFormData}
				onChange={setCopyFormData}
			/>
			<div className="space-y-1.5">
				<Label htmlFor={`${idPrefix}purpose`}>Purpose of notarization or notarial request</Label>
				<Input
					id={`${idPrefix}purpose`}
					value={value.purposeOfNotarization}
					onChange={event => onChange({ ...value, purposeOfNotarization: event.target.value })}
					disabled={disabled}
					placeholder="Why do you need this document notarized or this notarial request?"
					aria-invalid={purposeError ? true : undefined}
					aria-describedby={
						[`${idPrefix}purpose-helper`, purposeError ? `${idPrefix}purpose-error` : null]
							.filter(Boolean)
							.join(" ") || undefined
					}
				/>
				<p id={`${idPrefix}purpose-helper`} className="text-muted-foreground text-xs">
					A short reason is enough. For example, bidding, a bank requirement, inspection of ENB, or
					verification of a notarized document.
				</p>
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
}: {
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	disabled?: boolean
	showErrors?: boolean
}) {
	const appointmentValidation = validateNotarizationAppointment(scheduledNotarizationAt)
	const appointmentStarted = scheduledNotarizationAt.trim().length > 0
	const appointmentError =
		(showErrors || appointmentStarted) && !appointmentValidation.valid
			? appointmentValidation.errors[0]
			: undefined
	return (
		<Card>
			<CardHeader>
				<CardTitle>Preferred notarization appointment</CardTitle>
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
