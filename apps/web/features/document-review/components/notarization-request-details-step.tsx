"use client"

import * as React from "react"
import {
	documentTypeRequiresUnsigned,
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PH_NOTARIAL_DOCUMENT_TYPE_OPTIONS,
} from "@repo/contracts"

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
import { CopyRequestVerificationFormDialog } from "@/features/legal-templates/components/copy-request-verification-form-dialog"
import { isCopyRequestVerificationComplete } from "@/features/legal-templates/lib/copy-request-verification-pdf"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

import type { WizardNotarizationType } from "../lib/constants"
import {
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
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
	const validation = validateNotarizationDocumentDetails(value)
	const mustBeUnsigned = documentTypeRequiresUnsigned({
		phDocumentType: value.documentTypeSelection,
		documentType: value.documentTypeSelection === "other" ? value.customDocumentType : "",
	})
	const started =
		value.purposeOfNotarization.trim().length > 0 || value.documentTypeSelection.length > 0
	const isCopyRequest = value.notarizationType === "copy_certification"
	const [copyFormOpen, setCopyFormOpen] = React.useState(false)
	const storedCopyForm = value.copyRequestVerification ?? defaultCopyRequestVerification
	const copyFormData: CopyRequestVerificationData = {
		...storedCopyForm,
		enpName: storedCopyForm.enpName.trim() || enpName?.trim() || "",
	}
	const copyFormReady = isCopyRequestVerificationComplete(copyFormData)

	React.useEffect(() => {
		if (!isCopyRequest) setCopyFormOpen(false)
	}, [isCopyRequest])

	function setCopyFormData(next: CopyRequestVerificationData) {
		const purposeFromLetter = next.purpose.trim()
		onChange({
			...value,
			copyRequestVerification: next,
			...(purposeFromLetter && !value.purposeOfNotarization.trim()
				? { purposeOfNotarization: purposeFromLetter }
				: {}),
		})
	}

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
					options={PH_NOTARIAL_DOCUMENT_TYPE_OPTIONS}
					otherValue="other"
					otherMaxLength={PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH}
					placeholder={`Select document type${value.notarizationType === "jurat" || notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
					otherDescription="The notary sees this name when reviewing your request."
				/>
				{value.documentTypeSelection !== "other" ? (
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
						Fill out the Copy Request letter. That letter becomes the PDF shown in your REN or IEN
						notarization session.
					</p>
					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							variant="secondary"
							disabled={disabled}
							onClick={() => setCopyFormOpen(true)}
						>
							Fill out Form
						</Button>
						{copyFormReady ? (
							<p className="text-primary text-xs font-medium">
								Form ready — this letter will be used in the session.
							</p>
						) : showErrors ? (
							<p className="text-destructive text-xs" role="alert">
								Complete the Copy Request form before submitting.
							</p>
						) : null}
					</div>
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
				/>
				<p className="text-muted-foreground text-xs">
					A short reason is enough. For example, bidding, a bank requirement, inspection of ENB, or
					verification of a notarized document.
				</p>
			</div>
			{(showErrors || started) && !validation.valid ? (
				<p className="text-destructive text-sm" role="alert">
					{validation.errors[0]}
				</p>
			) : null}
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
	return (
		<Card>
			<CardHeader>
				<CardTitle>Preferred notarization appointment</CardTitle>
				<CardDescription>One appointment time for every document in this request.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-1.5">
				<Label htmlFor="upload-notarization-schedule">Appointment time</Label>
				<Input
					id="upload-notarization-schedule"
					type="datetime-local"
					value={scheduledNotarizationAt}
					onChange={event => onScheduleChange(event.target.value)}
					disabled={disabled}
				/>
				<p className="text-muted-foreground text-xs">
					This is the appointment time, not the date the document was signed.
				</p>
				{(showErrors || appointmentStarted) && !appointmentValidation.valid ? (
					<p className="text-destructive text-sm" role="alert">
						{appointmentValidation.errors[0]}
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
