"use client"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useEnpDocumentTypesForEnpQuery } from "@/features/enp-document-types/api/enp-document-types.hooks"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
} from "@/features/legal-templates/lib/document-instrument-options"

import type { WizardNotarizationType } from "../lib/constants"
import {
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"

export interface NotarizationDetailsDocument {
	fileObjectId: string
	displayName: string | null
}

interface NotarizationRequestDetailsStepProps {
	documents: NotarizationDetailsDocument[]
	detailsByFile: Record<string, NotarizationDocumentDetails>
	onDocumentChange: (fileObjectId: string, value: NotarizationDocumentDetails) => void
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	notarizationType: WizardNotarizationType
	enpId?: string | null
	disabled?: boolean
	/** Show field errors even before the client has typed in the field. */
	showErrors?: boolean
}

export function NotarizationRequestDetailsStep({
	documents,
	detailsByFile,
	onDocumentChange,
	scheduledNotarizationAt,
	onScheduleChange,
	notarizationType,
	enpId = null,
	disabled = false,
	showErrors = false,
}: NotarizationRequestDetailsStepProps) {
	const documentTypesQ = useEnpDocumentTypesForEnpQuery(enpId)
	const documentTypes = documentTypesQ.data ?? []
	const documentTypeOptions = [
		...documentTypes.map(documentType => ({
			value: documentType.name,
			label: `${documentType.name} · ₱${documentType.pricePhp.toLocaleString("en-PH")}`,
		})),
		...DOCUMENT_INSTRUMENT_OPTIONS.filter(
			option => !documentTypes.some(documentType => documentType.name === option.value)
		),
	]
	const appointmentValidation = validateNotarizationAppointment(scheduledNotarizationAt)
	const appointmentStarted = scheduledNotarizationAt.trim().length > 0

	return (
		<div className="space-y-4">
			{documents.map((document, index) => {
				const value = detailsByFile[document.fileObjectId] ?? {
					purposeOfNotarization: "",
					documentTypeSelection: "",
					customDocumentType: "",
				}
				const validation = validateNotarizationDocumentDetails(value)
				const started =
					value.purposeOfNotarization.trim().length > 0 || value.documentTypeSelection.length > 0
				const idPrefix = `upload-doc-${index}-`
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
						<CardContent className="space-y-4">
							<div className="space-y-1.5">
								<Label htmlFor={`${idPrefix}purpose`}>Purpose of notarization</Label>
								<Input
									id={`${idPrefix}purpose`}
									value={value.purposeOfNotarization}
									onChange={event =>
										onDocumentChange(document.fileObjectId, {
											...value,
											purposeOfNotarization: event.target.value,
										})
									}
									disabled={disabled}
									placeholder="Why do you need this document notarized?"
								/>
								<p className="text-muted-foreground text-xs">
									A short reason is enough. For example, a bank requirement or a property transfer.
								</p>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor={`${idPrefix}document-type`}>Document type</Label>
								<DocumentInstrumentSelect
									id={`${idPrefix}document-type`}
									label=""
									selected={value.documentTypeSelection}
									customTitle={value.customDocumentType}
									onSelectedChange={documentTypeSelection =>
										onDocumentChange(document.fileObjectId, { ...value, documentTypeSelection })
									}
									onCustomTitleChange={customDocumentType =>
										onDocumentChange(document.fileObjectId, { ...value, customDocumentType })
									}
									disabled={disabled}
									options={documentTypeOptions}
									placeholder={`Select document type${notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
									otherDescription="The notary sees this name when reviewing your request."
								/>
								{value.documentTypeSelection !== DOCUMENT_INSTRUMENT_OTHER_VALUE ? (
									<p className="text-muted-foreground text-xs">
										Choose the closest match. If your document is not listed, select Other and type
										its name.
									</p>
								) : null}
								{documentTypesQ.isLoading ? (
									<p className="text-muted-foreground text-xs">
										Loading your notary&apos;s document types…
									</p>
								) : null}
							</div>
							{(showErrors || started) && !validation.valid ? (
								<p className="text-destructive text-sm" role="alert">
									{validation.errors[0]}
								</p>
							) : null}
						</CardContent>
					</Card>
				)
			})}
			<Card>
				<CardHeader>
					<CardTitle>Preferred notarization appointment</CardTitle>
					<CardDescription>
						One appointment time for every document in this request.
					</CardDescription>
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
		</div>
	)
}
