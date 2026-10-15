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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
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
	const selectedDocumentType = documentTypes.find(type => type.name === value.documentType)
	const selectedPreset = DOCUMENT_INSTRUMENT_OPTIONS.find(
		option => option.value === value.documentType
	)
	const presetSelected =
		selectedPreset?.value ?? (value.documentType ? DOCUMENT_INSTRUMENT_OTHER_VALUE : "")
	const presetCustomTitle =
		presetSelected === DOCUMENT_INSTRUMENT_OTHER_VALUE && !selectedPreset ? value.documentType : ""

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
					{documentTypes.length > 0 ? (
						<Select
							value={selectedDocumentType?.name || undefined}
							onValueChange={documentType =>
								onChange({ ...value, documentType: documentType ?? "" })
							}
							disabled={disabled}
						>
							<SelectTrigger id="upload-document-type" className="w-full">
								<SelectValue>{selectedDocumentType?.name ?? "Select document type"}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{documentTypes.map(documentType => (
									<SelectItem key={documentType.id} value={documentType.name}>
										{documentType.name} · ₱{documentType.pricePhp.toLocaleString("en-PH")}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					) : (
						<DocumentInstrumentSelect
							id="upload-document-type"
							label=""
							selected={presetSelected}
							customTitle={presetCustomTitle}
							onSelectedChange={selected =>
								onChange({
									...value,
									documentType: selected === DOCUMENT_INSTRUMENT_OTHER_VALUE ? "" : selected,
								})
							}
							onCustomTitleChange={customTitle => onChange({ ...value, documentType: customTitle })}
							disabled={disabled}
							placeholder={`Select document type${notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
						/>
					)}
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
