"use client"

import * as React from "react"

import type {
	AttestationPrincipalCapacity,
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
	/** Attached file this block belongs to. Shown as the card heading. */
	documentName?: string
	/** Keeps field ids unique when several documents are on the same step. */
	idPrefix?: string
	principalName?: string
	/** Booking client's email. Additional parties cannot reuse it. */
	clientEmail?: string | null
	sessionMode?: "remote" | "in_person" | "hybrid"
	disabled?: boolean
}

export function DocumentSigningDetailsStep({
	value,
	onChange,
	documentName,
	idPrefix = "",
	principalName = "",
	clientEmail = null,
	sessionMode,
	disabled = false,
}: DocumentSigningDetailsStepProps) {
	const representativeAvailable = sessionMode !== "remote"
	const normalized = normalizeSigningDetails({
		...value,
		principalCapacity: representativeAvailable ? value.principalCapacity : "individual",
		parties: value.parties.map((party, index) =>
			index === 0 && principalName.trim() ? { ...party, name: principalName.trim() } : party
		),
	})
	const validation = validateSigningDetails(normalized, {
		clientEmail,
		requireWitnessEmail: sessionMode !== "hybrid",
	})

	function update(next: DocumentSigningDetails) {
		onChange(normalizeSigningDetails(next))
	}

	function updateParty(index: number, patch: Partial<DocumentSigningPartyDetail>) {
		update({
			...normalized,
			parties: normalized.parties.map((party, partyIndex) =>
				partyIndex === index ? { ...party, ...patch } : party
			),
		})
	}

	function changeStructure(structure: DocumentSigningDetails["partyStructure"]) {
		const parties =
			structure === "individual"
				? normalized.parties.slice(0, 1)
				: normalized.parties.length > 1
					? normalized.parties
					: [...normalized.parties, createEmptyParty(1)]
		update({ ...normalized, partyStructure: structure, parties })
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="truncate" title={documentName || undefined}>
					{documentName?.trim() || "Signing details"}
				</CardTitle>
				<CardDescription>
					Tell us who will sign and whether this document has already been signed.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="space-y-2">
					<Label>Document status</Label>
					<RadioGroup
						value={normalized.mode}
						onValueChange={mode => update(switchSigningMode(normalized, mode as SigningMode))}
						disabled={disabled}
						className="grid gap-3 sm:grid-cols-2"
					>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="live" />
							For signing during the notarization session
						</Label>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="pre_signed" />
							Already pre-signed
						</Label>
					</RadioGroup>
				</div>

				<div className="space-y-2">
					<Label>Who is signing?</Label>
					<RadioGroup
						value={normalized.partyStructure}
						onValueChange={value =>
							changeStructure(value as DocumentSigningDetails["partyStructure"])
						}
						disabled={disabled}
						className="grid gap-3 sm:grid-cols-2"
					>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="individual" />
							One principal
						</Label>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="multiple" />
							Multiple parties
						</Label>
					</RadioGroup>
				</div>

				{representativeAvailable ? (
					<div className="space-y-2">
						<Label>Principal capacity</Label>
						<p className="text-muted-foreground text-xs">
							Choose whether the principal signs personally or on behalf of another person or
							organization.
						</p>
						<RadioGroup
							value={normalized.principalCapacity}
							onValueChange={value =>
								update({
									...normalized,
									principalCapacity: value as AttestationPrincipalCapacity,
								})
							}
							disabled={disabled}
							className="grid gap-3 sm:grid-cols-2"
						>
							<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
								<RadioGroupItem value="individual" />
								Individual capacity
							</Label>
							<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
								<RadioGroupItem value="representative" />
								Representative capacity
							</Label>
						</RadioGroup>
					</div>
				) : null}

				<div className="space-y-4">
					{normalized.parties.map((party, index) => (
						<div key={party.partyIndex} className="space-y-4 rounded-md border p-4">
							<div className="flex items-start justify-between gap-3">
								{index === 0 ? (
									<div className="space-y-1.5">
										<Label htmlFor={`${idPrefix}upload-party-name-${index}`}>Principal name</Label>
										<Input
											id={`${idPrefix}upload-party-name-${index}`}
											value={party.name}
											readOnly
											disabled
										/>
										<p className="text-muted-foreground text-xs">
											Fetched from your verified profile and cannot be edited here.
										</p>
									</div>
								) : (
									<div className="grid flex-1 gap-4 sm:grid-cols-2">
										<div className="space-y-1.5">
											<Label htmlFor={`${idPrefix}upload-party-first-${index}`}>First name</Label>
											<Input
												id={`${idPrefix}upload-party-first-${index}`}
												value={party.firstName ?? ""}
												onChange={event => updateParty(index, { firstName: event.target.value })}
												disabled={disabled}
												autoComplete="given-name"
											/>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor={`${idPrefix}upload-party-middle-${index}`}>
												Middle name (optional)
											</Label>
											<Input
												id={`${idPrefix}upload-party-middle-${index}`}
												value={party.middleName ?? ""}
												onChange={event => updateParty(index, { middleName: event.target.value })}
												disabled={disabled}
												autoComplete="additional-name"
											/>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor={`${idPrefix}upload-party-last-${index}`}>Last name</Label>
											<Input
												id={`${idPrefix}upload-party-last-${index}`}
												value={party.lastName ?? ""}
												onChange={event => updateParty(index, { lastName: event.target.value })}
												disabled={disabled}
												autoComplete="family-name"
											/>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor={`${idPrefix}upload-party-suffix-${index}`}>
												Suffix (optional)
											</Label>
											<Input
												id={`${idPrefix}upload-party-suffix-${index}`}
												value={party.suffix ?? ""}
												onChange={event => updateParty(index, { suffix: event.target.value })}
												disabled={disabled}
												autoComplete="honorific-suffix"
											/>
										</div>
									</div>
								)}
								{index > 0 ? (
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() =>
											update({
												...normalized,
												parties: normalized.parties.filter((_, partyIndex) => partyIndex !== index),
											})
										}
										disabled={disabled}
										aria-label={`Remove additional party ${index + 1}`}
									>
										Remove
									</Button>
								) : null}
							</div>
							{index > 0 && sessionMode !== "hybrid" ? (
								<div className="space-y-1.5">
									<Label htmlFor={`${idPrefix}upload-party-email-${index}`}>Witness email</Label>
									<Input
										id={`${idPrefix}upload-party-email-${index}`}
										type="email"
										autoComplete="email"
										value={party.email ?? ""}
										onChange={event => updateParty(index, { email: event.target.value })}
										disabled={disabled}
									/>
								</div>
							) : null}
							<div className="grid gap-4 sm:grid-cols-2">
								{normalized.mode === "pre_signed" ? (
									<div className="space-y-1.5">
										<Label htmlFor={`${idPrefix}upload-party-date-${index}`}>
											Date document was signed
										</Label>
										<Input
											id={`${idPrefix}upload-party-date-${index}`}
											type="date"
											value={party.signedAt ?? ""}
											onChange={event => updateParty(index, { signedAt: event.target.value })}
											disabled={disabled}
										/>
									</div>
								) : null}
								<div className="space-y-1.5">
									<Label htmlFor={`${idPrefix}upload-party-location-${index}`}>
										{normalized.mode === "pre_signed"
											? "Location where this was signed"
											: "Place of signing (city / province)"}
									</Label>
									<Input
										id={`${idPrefix}upload-party-location-${index}`}
										value={party.signedLocation ?? ""}
										onChange={event => updateParty(index, { signedLocation: event.target.value })}
										disabled={disabled}
									/>
									{normalized.mode === "live" ? (
										<p className="text-muted-foreground text-xs">
											Where this signer will be when they sign. This is printed in the notarial
											register.
										</p>
									) : null}
								</div>
							</div>
						</div>
					))}
					{normalized.partyStructure === "multiple" && normalized.parties.length < 20 ? (
						<Button
							type="button"
							variant="outline"
							onClick={() =>
								update({
									...normalized,
									parties: [...normalized.parties, createEmptyParty(normalized.parties.length)],
								})
							}
							disabled={disabled}
						>
							Add party
						</Button>
					) : null}
				</div>

				{normalized.mode === "live" ? (
					<p className="bg-muted/40 text-muted-foreground rounded-md border p-3 text-sm">
						The signing date is captured during the notarization session.
					</p>
				) : null}
				{!validation.valid ? (
					<p className="text-destructive text-sm" role="alert">
						{validation.errors[0]}
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
