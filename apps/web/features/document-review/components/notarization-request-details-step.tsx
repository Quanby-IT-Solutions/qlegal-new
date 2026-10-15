"use client"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import type { WizardNotarizationType } from "../lib/constants"
import {
	validateNotarizationRequestDetails,
	type NotarizationRequestDetails,
} from "../lib/notarization-request-details"

interface NotarizationRequestDetailsStepProps {
	value: NotarizationRequestDetails
	notarizationType: WizardNotarizationType
	onChange: (value: NotarizationRequestDetails) => void
	disabled?: boolean
}

export function NotarizationRequestDetailsStep({
	value,
	notarizationType,
	onChange,
	disabled = false,
}: NotarizationRequestDetailsStepProps) {
	const validation = validateNotarizationRequestDetails(value)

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
					<Input
						id="upload-document-type"
						value={value.documentType}
						onChange={event => onChange({ ...value, documentType: event.target.value })}
						disabled={disabled}
						placeholder={`e.g. ${notarizationType === "jurat" ? "Affidavit" : "Special power of attorney"}`}
					/>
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
