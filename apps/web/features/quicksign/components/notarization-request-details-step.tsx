"use client"

import * as React from "react"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

import type { NotarizationType } from "../lib/fixtures"
import {
	validateNotarizationRequestDetails,
	type NotarizationRequestDetails,
} from "../lib/notarization-request-details"

interface NotarizationRequestDetailsStepProps {
	value: NotarizationRequestDetails
	notarizationType: NotarizationType
	onChange: (value: NotarizationRequestDetails) => void
	disabled?: boolean
	onValidityChange: (valid: boolean) => void
}

export function NotarizationRequestDetailsStep({
	value,
	notarizationType,
	onChange,
	disabled = false,
	onValidityChange,
}: NotarizationRequestDetailsStepProps) {
	const valid = Boolean(
		value.purposeOfNotarization.trim() &&
		value.documentType.trim() &&
		value.scheduledNotarizationAt.trim()
	)
	React.useEffect(() => {
		onValidityChange(validateNotarizationRequestDetails(value).valid)
	}, [onValidityChange, value])

	return (
		<Card className="mx-auto w-full max-w-2xl">
			<CardHeader>
				<CardTitle>Notarization details</CardTitle>
				<CardDescription>
					Provide the document and appointment details for this{" "}
					{notarizationType.replaceAll("_", " ")}.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				<div className="space-y-1.5">
					<Label htmlFor="qs-document-type">Document type</Label>
					<Input
						id="qs-document-type"
						value={value.documentType}
						onChange={e => onChange({ ...value, documentType: e.target.value })}
						disabled={disabled}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="qs-purpose-of-notarization">Purpose of notarization</Label>
					<Textarea
						id="qs-purpose-of-notarization"
						value={value.purposeOfNotarization}
						onChange={e => onChange({ ...value, purposeOfNotarization: e.target.value })}
						disabled={disabled}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="qs-notarization-schedule">Notarization appointment date and time</Label>
					<Input
						id="qs-notarization-schedule"
						type="datetime-local"
						value={value.scheduledNotarizationAt}
						onChange={e => onChange({ ...value, scheduledNotarizationAt: e.target.value })}
						disabled={disabled}
					/>
					<p className="text-muted-foreground text-xs">
						This is the appointment time, not the date a pre-signed document was signed.
					</p>
				</div>
				{!valid ? (
					<p className="text-muted-foreground text-sm">Complete all fields to continue.</p>
				) : null}
			</CardContent>
		</Card>
	)
}
