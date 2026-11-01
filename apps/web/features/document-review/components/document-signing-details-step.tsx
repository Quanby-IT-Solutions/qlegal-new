"use client"

import * as React from "react"

import {
	signingPartyDisplayName,
	signingPartyEmailLabel,
	type AttestationPrincipalCapacity,
	type DocumentNotarizationMode,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type PartySigningStatus,
	type SigningMode,
	type SigningPartyRole,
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
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

import {
	createEmptyParty,
	effectiveDocumentNotarizationMode,
	normalizeSigningDetails,
	switchSigningMode,
	validateSigningDetails,
} from "../lib/document-signing-details"

const ADDED_PARTY_ROLES = [
	{ value: "client", label: "Client" },
	{ value: "witness", label: "Witness" },
] as const

const PARTY_SIGNING_STATUS_OPTIONS = [
	{ value: "pre_signed", label: "Pre-signed" },
	{ value: "to_sign", label: "To sign (signs during session)" },
] as const

const NOTARIZATION_MODE_OPTIONS = [
	{ value: "in_person", label: "IEN (in person)" },
	{ value: "remote", label: "REN (remote)" },
	{ value: "hybrid", label: "Hybrid (mode per signer)" },
] as const

const SIGNER_MODE_OPTIONS = [
	{ value: "in_person", label: "IEN" },
	{ value: "remote", label: "REN" },
] as const

function partySigningStatusLabel(status: string | null): string {
	return (
		PARTY_SIGNING_STATUS_OPTIONS.find(option => option.value === status)?.label ??
		"Select signing status"
	)
}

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
	/** Party structure chosen in the upload's first step; hides the in-card picker. */
	lockedPartyStructure?: DocumentSigningDetails["partyStructure"]
	/**
	 * Multi-document uploads: show this document's own notarization mode (IEN, REN,
	 * or hybrid with a mode per signer). It starts from the upload's session mode.
	 */
	showNotarizationMode?: boolean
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
	lockedPartyStructure,
	showNotarizationMode = false,
}: DocumentSigningDetailsStepProps) {
	const documentMode = showNotarizationMode
		? effectiveDocumentNotarizationMode(value, sessionMode)
		: (sessionMode ?? null)
	const representativeAvailable = documentMode !== "remote"
	const normalized = normalizeSigningDetails({
		...value,
		...(showNotarizationMode && documentMode ? { notarizationMode: documentMode } : {}),
		partyStructure: lockedPartyStructure ?? value.partyStructure,
		principalCapacity: representativeAvailable ? value.principalCapacity : "individual",
		parties: value.parties.map((party, index) =>
			index === 0 && principalName.trim() ? { ...party, name: principalName.trim() } : party
		),
	})
	const perPartySigningStatus =
		normalized.mode === "pre_signed" && normalized.partyStructure === "multiple"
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
				{showNotarizationMode ? (
					<div className="space-y-2">
						<Label id={`${idPrefix}upload-notarization-mode`}>Notarization mode</Label>
						<RadioGroup
							value={normalized.notarizationMode ?? null}
							onValueChange={mode =>
								update({
									...normalized,
									notarizationMode: mode as DocumentNotarizationMode,
								})
							}
							disabled={disabled}
							aria-labelledby={`${idPrefix}upload-notarization-mode`}
							className="grid gap-3 sm:grid-cols-3"
						>
							{NOTARIZATION_MODE_OPTIONS.map(option => (
								<Label
									key={option.value}
									className="flex cursor-pointer items-center gap-2 rounded-md border p-3"
								>
									<RadioGroupItem value={option.value} aria-label={option.label} />
									{option.label}
								</Label>
							))}
						</RadioGroup>
					</div>
				) : null}

				<div className="space-y-2">
					<Label>Document status</Label>
					<RadioGroup
						value={normalized.mode}
						onValueChange={mode => update(switchSigningMode(normalized, mode as SigningMode))}
						disabled={disabled}
						className="grid gap-3 sm:grid-cols-2"
					>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem
								value="live"
								aria-label="For signing during the notarization session"
							/>
							For signing during the notarization session
						</Label>
						<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
							<RadioGroupItem value="pre_signed" aria-label="Already pre-signed" />
							Already pre-signed
						</Label>
					</RadioGroup>
				</div>

				{lockedPartyStructure ? (
					<div className="space-y-1">
						<Label>Who is signing?</Label>
						<p className="text-muted-foreground text-sm">
							{lockedPartyStructure === "multiple" ? "Multiple parties" : "Single party"}
						</p>
					</div>
				) : (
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
								<RadioGroupItem value="individual" aria-label="One principal" />
								One principal
							</Label>
							<Label className="flex cursor-pointer items-center gap-2 rounded-md border p-3">
								<RadioGroupItem value="multiple" aria-label="Multiple parties" />
								Multiple parties
							</Label>
						</RadioGroup>
					</div>
				)}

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
									<div className="flex-1 space-y-4">
										<div className="space-y-1.5">
											<Label id={`${idPrefix}upload-party-role-${index}`}>Role</Label>
											<RadioGroup
												value={party.role ?? "witness"}
												onValueChange={role =>
													updateParty(index, { role: role as SigningPartyRole })
												}
												disabled={disabled}
												aria-labelledby={`${idPrefix}upload-party-role-${index}`}
												className="grid gap-2 sm:grid-cols-2"
											>
												{ADDED_PARTY_ROLES.map(option => (
													<Label
														key={option.value}
														className="flex cursor-pointer items-center gap-2 rounded-md border p-3"
													>
														<RadioGroupItem value={option.value} />
														{option.label}
													</Label>
												))}
											</RadioGroup>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor={`${idPrefix}upload-party-name-${index}`}>Full name</Label>
											<Input
												id={`${idPrefix}upload-party-name-${index}`}
												value={signingPartyDisplayName(party)}
												onChange={event =>
													updateParty(index, {
														name: event.target.value,
														firstName: "",
														middleName: "",
														lastName: "",
														suffix: "",
													})
												}
												disabled={disabled}
												autoComplete="name"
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
									<Label htmlFor={`${idPrefix}upload-party-email-${index}`}>
										{signingPartyEmailLabel(party.role)}
									</Label>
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
							{normalized.notarizationMode === "hybrid" ? (
								<div className="space-y-1.5">
									<Label id={`${idPrefix}upload-party-mode-${index}`}>Signer mode</Label>
									<RadioGroup
										value={party.appearanceMode ?? null}
										onValueChange={mode =>
											updateParty(index, {
												appearanceMode: mode as "in_person" | "remote",
											})
										}
										disabled={disabled}
										aria-labelledby={`${idPrefix}upload-party-mode-${index}`}
										aria-required
										className="grid gap-2 sm:grid-cols-2"
									>
										{SIGNER_MODE_OPTIONS.map(option => (
											<Label
												key={option.value}
												className="flex cursor-pointer items-center gap-2 rounded-md border p-3"
											>
												<RadioGroupItem
													value={option.value}
													aria-label={`Party ${index + 1} ${option.label}`}
												/>
												{option.label}
											</Label>
										))}
									</RadioGroup>
								</div>
							) : null}
							{perPartySigningStatus ? (
								<div className="space-y-1.5">
									<Label htmlFor={`${idPrefix}upload-party-signing-status-${index}`}>
										Signing status
									</Label>
									<Select
										value={party.signingStatus ?? null}
										onValueChange={next => {
											if (next !== "pre_signed" && next !== "to_sign") return
											const signingStatus = next as PartySigningStatus
											updateParty(
												index,
												signingStatus === "to_sign"
													? { signingStatus, signedAt: null, signedLocation: null }
													: { signingStatus }
											)
										}}
										disabled={disabled}
									>
										<SelectTrigger
											id={`${idPrefix}upload-party-signing-status-${index}`}
											className="w-full"
											aria-required
										>
											<SelectValue>
												{(selected: string | null) => partySigningStatusLabel(selected)}
											</SelectValue>
										</SelectTrigger>
										<SelectContent>
											{PARTY_SIGNING_STATUS_OPTIONS.map(option => (
												<SelectItem key={option.value} value={option.value}>
													{option.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							) : null}
							{normalized.mode === "pre_signed" &&
							(!perPartySigningStatus || party.signingStatus === "pre_signed") ? (
								<div className="grid gap-4 sm:grid-cols-2">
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
									<div className="space-y-1.5">
										<Label htmlFor={`${idPrefix}upload-party-location-${index}`}>
											Location where this was signed
										</Label>
										<Input
											id={`${idPrefix}upload-party-location-${index}`}
											value={party.signedLocation ?? ""}
											onChange={event => updateParty(index, { signedLocation: event.target.value })}
											disabled={disabled}
										/>
									</div>
								</div>
							) : null}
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
