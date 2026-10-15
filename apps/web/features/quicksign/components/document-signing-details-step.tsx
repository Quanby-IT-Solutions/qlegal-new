"use client"

import * as React from "react"

import type {
	DocumentSigningDetails,
	DocumentSigningPartyDetail,
	SigningMode,
} from "@repo/contracts"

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
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"

import {
	createEmptyParty,
	normalizeSigningDetails,
	switchSigningMode,
	validateSigningDetails,
} from "../lib/document-signing-details"

interface DocumentSigningDetailsStepProps {
	value: DocumentSigningDetails
	onChange: (value: DocumentSigningDetails) => void
	disabled?: boolean
	onValidityChange: (valid: boolean) => void
}

export function DocumentSigningDetailsStep({
	value,
	onChange,
	disabled = false,
	onValidityChange,
}: DocumentSigningDetailsStepProps) {
	const normalized = normalizeSigningDetails(value)
	const validation = validateSigningDetails(normalized)

	React.useEffect(() => {
		onValidityChange(validation.valid)
	}, [onValidityChange, validation.valid])

	function update(next: DocumentSigningDetails) {
		onChange(normalizeSigningDetails(next))
	}

	function changeMode(mode: unknown) {
		update(switchSigningMode(normalized, mode as SigningMode))
	}

	function changeStructure(partyStructure: unknown) {
		const structure = partyStructure as DocumentSigningDetails["partyStructure"]
		const nextParties =
			structure === "individual"
				? normalized.parties.slice(0, 1)
				: normalized.parties.length > 1
					? normalized.parties
					: [...normalized.parties, createEmptyParty(1)]
		update({ ...normalized, partyStructure: structure, parties: nextParties })
	}

	function updateParty(index: number, patch: Partial<DocumentSigningPartyDetail>) {
		update({
			...normalized,
			parties: normalized.parties.map((party, partyIndex) =>
				partyIndex === index ? { ...party, ...patch } : party
			),
		})
	}

	function addParty() {
		if (normalized.parties.length >= 20) return
		update({
			...normalized,
			partyStructure: "multiple",
			parties: [...normalized.parties, createEmptyParty(normalized.parties.length)],
		})
	}

	function removeParty(index: number) {
		if (normalized.parties.length <= 1) return
		update({
			...normalized,
			parties: normalized.parties.filter((_, partyIndex) => partyIndex !== index),
		})
	}

	return (
		<Card className="mx-auto w-full max-w-2xl">
			<CardHeader>
				<CardTitle>Signing details</CardTitle>
				<CardDescription>
					Tell us whether the document will be signed during the session or was already signed.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="space-y-2">
					<Label>How will this document be signed?</Label>
					<RadioGroup
						value={normalized.mode}
						onValueChange={changeMode}
						disabled={disabled}
						className="grid gap-3 sm:grid-cols-2"
					>
						<div className="flex items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="live" id="signing-mode-live" />
							<Label htmlFor="signing-mode-live">For signing</Label>
						</div>
						<div className="flex items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="pre_signed" id="signing-mode-pre-signed" />
							<Label htmlFor="signing-mode-pre-signed">Pre-signed</Label>
						</div>
					</RadioGroup>
				</div>

				<div className="space-y-2">
					<Label>Who signed or will sign this document?</Label>
					<RadioGroup
						value={normalized.partyStructure}
						onValueChange={changeStructure}
						disabled={disabled}
						className="grid gap-3 sm:grid-cols-2"
					>
						<div className="flex items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="individual" id="party-structure-individual" />
							<Label htmlFor="party-structure-individual">Individual</Label>
						</div>
						<div className="flex items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="multiple" id="party-structure-multiple" />
							<Label htmlFor="party-structure-multiple">Multiple parties</Label>
						</div>
					</RadioGroup>
				</div>

				{normalized.mode === "live" ? (
					<div className="bg-muted/40 rounded-md border p-4 text-sm">
						<p className="font-medium">Captured during signing</p>
						<p className="text-muted-foreground mt-1">
							The signing date and location will be recorded from the signing session. You do not
							need to enter historical signing facts now.
						</p>
					</div>
				) : (
					<div className="space-y-4">
						{normalized.parties.map((party, index) => (
							<div key={party.partyIndex} className="space-y-4 rounded-md border p-4">
								<div className="flex items-center justify-between gap-2">
									<p className="text-sm font-medium">Party {index + 1}</p>
									{normalized.partyStructure === "multiple" && normalized.parties.length > 1 ? (
										<Button
											type="button"
											variant="ghost"
											size="sm"
											onClick={() => removeParty(index)}
											disabled={disabled}
										>
											Remove
										</Button>
									) : null}
								</div>
								<div className="space-y-1.5">
									<Label htmlFor={`signing-party-name-${index}`}>
										{normalized.partyStructure === "individual"
											? "Name of signatory"
											: "Name of party"}
									</Label>
									<Input
										id={`signing-party-name-${index}`}
										value={party.name}
										onChange={e => updateParty(index, { name: e.target.value })}
										disabled={disabled}
									/>
								</div>
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label htmlFor={`signing-party-date-${index}`}>Date document was signed</Label>
										<Input
											id={`signing-party-date-${index}`}
											type="date"
											value={party.signedAt ?? ""}
											onChange={e => updateParty(index, { signedAt: e.target.value })}
											disabled={disabled}
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor={`signing-party-location-${index}`}>
											{normalized.partyStructure === "individual"
												? "Location of party when signed"
												: "Location of parties when signed"}
										</Label>
										<Input
											id={`signing-party-location-${index}`}
											value={party.signedLocation ?? ""}
											onChange={e => updateParty(index, { signedLocation: e.target.value })}
											disabled={disabled}
										/>
									</div>
								</div>
								{!validation.valid && validation.errors[index] ? (
									<p className="text-destructive text-sm" role="alert">
										{validation.errors[index]}
									</p>
								) : null}
							</div>
						))}
						{normalized.partyStructure === "multiple" ? (
							<Button
								type="button"
								variant="outline"
								onClick={addParty}
								disabled={disabled || normalized.parties.length >= 20}
							>
								Add party
							</Button>
						) : null}
					</div>
				)}
			</CardContent>
		</Card>
	)
}
