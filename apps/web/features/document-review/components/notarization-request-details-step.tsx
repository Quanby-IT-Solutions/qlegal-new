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
	validateNotarizationRequestDetails,
	type NotarizationRequestDetails,
} from "../lib/notarization-request-details"

interface NotarizationRequestDetailsStepProps {
	value: NotarizationRequestDetails
	notarizationType: WizardNotarizationType
	enpId?: string | null
	onChange: (value: NotarizationRequestDetails) => void
	disabled?: boolean
}

export function NotarizationRequestDetailsStep({
	value,
	notarizationType,
	enpId = null,
	onChange,
	disabled = false,
}: NotarizationRequestDetailsStepProps) {
	const validation = validateNotarizationRequestDetails(value)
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

	return (
		<Card>
			<CardHeader>
				<CardTitle>Notarization details</CardTitle>
				<CardDescription>
					These details help the notary understand your request and are separate from the document
					signing date.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1.5">
					<Label htmlFor="upload-notarization-purpose">Purpose of notarization</Label>
					<Input
						id="upload-notarization-purpose"
						value={value.purposeOfNotarization}
						onChange={event => onChange({ ...value, purposeOfNotarization: event.target.value })}
						disabled={disabled}
						placeholder="Why do you need this document notarized?"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="upload-document-type">Document type</Label>
					<DocumentInstrumentSelect
						id="upload-document-type"
						label=""
						selected={value.documentType}
						customTitle={value.documentType}
						onSelectedChange={selected =>
							onChange({
								...value,
								documentType: selected === DOCUMENT_INSTRUMENT_OTHER_VALUE ? "" : selected,
							})
						}
						onCustomTitleChange={customTitle => onChange({ ...value, documentType: customTitle })}
						disabled={disabled}
						options={documentTypeOptions}
						placeholder={`Select document type${notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
					/>
					{documentTypesQ.isLoading ? (
						<p className="text-muted-foreground text-xs">
							Loading your notary&apos;s document types…
						</p>
					) : null}
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="upload-notarization-schedule">Preferred notarization appointment</Label>
					<Input
						id="upload-notarization-schedule"
						type="datetime-local"
						value={value.scheduledNotarizationAt}
						onChange={event => onChange({ ...value, scheduledNotarizationAt: event.target.value })}
						disabled={disabled}
					/>
					<p className="text-muted-foreground text-xs">
						This is the appointment time, not the date the document was signed.
					</p>
				</div>
				{!validation.valid ? (
					<p className="text-destructive text-sm" role="alert">
						{validation.errors[0]}
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
