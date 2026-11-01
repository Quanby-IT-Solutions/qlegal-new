"use client"

import type { DocumentNotarizationMode } from "@repo/contracts"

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
import { cn } from "@/core/lib/utils"

import type { WizardNotarizationType } from "../lib/constants"
import type { NotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	changePartyType,
	createEmptySigner,
	MAX_UPLOAD_SIGNERS,
	signerUsesRen,
	uploaderDisplayName,
	type UploadDocumentDraft,
	type UploadDocumentDraftErrors,
	type UploaderIdentity,
	type UploadSignerDraft,
} from "../lib/upload-document-draft"
import { NotarizationDocumentInfoFields } from "./notarization-request-details-step"

interface ChoiceOption<T extends string> {
	value: T
	label: string
}

/** A small radio group of buttons; one group per question so labels can repeat per signer. */
function ChoiceGroup<T extends string>({
	label,
	value,
	options,
	onChange,
	disabled,
	error,
}: {
	label: string
	value: T | null
	options: ReadonlyArray<ChoiceOption<T>>
	onChange: (value: T) => void
	disabled?: boolean
	error?: string
}) {
	return (
		<div className="space-y-1.5">
			<p className="text-sm font-medium">{label}</p>
			<div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
				{options.map(option => {
					const selected = value === option.value
					return (
						<button
							key={option.value}
							type="button"
							role="radio"
							aria-checked={selected}
							disabled={disabled}
							onClick={() => onChange(option.value)}
							className={cn(
								"rounded-lg border px-3 py-1.5 text-sm transition-colors disabled:opacity-60",
								selected
									? "border-primary bg-primary/5 ring-primary/25 font-medium ring-1"
									: "border-border bg-background hover:bg-muted/50"
							)}
						>
							{option.label}
						</button>
					)
				})}
			</div>
			<FieldError message={error} />
		</div>
	)
}

function FieldError({ message }: { message?: string }) {
	if (!message) return null
	return (
		<p className="text-destructive text-xs" role="alert">
			{message}
		</p>
	)
}

function TextField({
	id,
	label,
	value,
	onChange,
	disabled,
	error,
	type = "text",
	readOnly = false,
}: {
	id: string
	label: string
	value: string
	onChange?: (value: string) => void
	disabled?: boolean
	error?: string
	type?: string
	readOnly?: boolean
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				type={type}
				value={value}
				readOnly={readOnly}
				onChange={event => onChange?.(event.target.value)}
				disabled={disabled}
				aria-invalid={error ? true : undefined}
			/>
			<FieldError message={error} />
		</div>
	)
}

const PARTY_TYPE_OPTIONS = [
	{ value: "individual", label: "Single party" },
	{ value: "multiple", label: "Multiple parties" },
] as const
const SINGLE_MODE_OPTIONS = [
	{ value: "remote", label: "Remote (REN)" },
	{ value: "in_person", label: "In-person (IEN)" },
] as const
const MULTI_MODE_OPTIONS = [...SINGLE_MODE_OPTIONS, { value: "hybrid", label: "Hybrid" }] as const
const SIGNING_TYPE_OPTIONS = [
	{ value: "pre_signed", label: "Pre-signed" },
	{ value: "to_sign", label: "For signature" },
] as const
const CAPACITY_OPTIONS = [
	{ value: "individual", label: "Individual" },
	{ value: "representative", label: "Representative" },
] as const
const ROLE_OPTIONS = [
	{ value: "client", label: "Client" },
	{ value: "witness", label: "Witness" },
] as const

function modeLabel(mode: DocumentNotarizationMode): string {
	return MULTI_MODE_OPTIONS.find(option => option.value === mode)?.label ?? mode
}

function SignerFields({
	idPrefix,
	index,
	signer,
	uploader,
	multiple,
	mode,
	errors,
	disabled,
	onChange,
	onRemove,
	renForced,
}: {
	renForced: boolean
	idPrefix: string
	index: number
	signer: UploadSignerDraft
	uploader: UploaderIdentity
	multiple: boolean
	mode: DocumentNotarizationMode | null
	errors: UploadDocumentDraftErrors
	disabled: boolean
	onChange: (patch: Partial<UploadSignerDraft>) => void
	onRemove?: () => void
}) {
	const at = (field: string) => errors[`signers.${index}.${field}`]
	const id = (field: string) => `${idPrefix}signer-${index}-${field}`
	const heading = signer.isUploader ? "You (signer 1)" : `Signer ${index + 1}`
	return (
		<fieldset
			className="border-border/80 space-y-3 rounded-xl border p-3"
			aria-label={signer.isUploader ? "Your details" : heading}
		>
			<div className="flex items-center justify-between gap-2">
				<legend className="text-sm font-semibold">{heading}</legend>
				{onRemove ? (
					<Button type="button" variant="ghost" size="sm" onClick={onRemove} disabled={disabled}>
						Remove {heading.toLowerCase()}
					</Button>
				) : null}
			</div>
			{signer.isUploader ? (
				<div className="grid gap-3 sm:grid-cols-2">
					<TextField
						id={id("name")}
						label="Name"
						value={uploaderDisplayName(uploader)}
						readOnly
						disabled={disabled}
					/>
					<TextField
						id={id("email")}
						label="Email"
						value={signer.email}
						readOnly
						disabled={disabled}
					/>
					<p className="text-muted-foreground text-xs sm:col-span-2">
						From your account. You are the client on this document.
					</p>
				</div>
			) : (
				<>
					<div className="grid gap-3 sm:grid-cols-2">
						<TextField
							id={id("first-name")}
							label="First name"
							value={signer.firstName}
							onChange={firstName => onChange({ firstName })}
							disabled={disabled}
							error={at("firstName")}
						/>
						<TextField
							id={id("middle-name")}
							label="Middle name (optional)"
							value={signer.middleName}
							onChange={middleName => onChange({ middleName })}
							disabled={disabled}
						/>
						<TextField
							id={id("last-name")}
							label="Last name"
							value={signer.lastName}
							onChange={lastName => onChange({ lastName })}
							disabled={disabled}
							error={at("lastName")}
						/>
						<TextField
							id={id("suffix")}
							label="Suffix (optional)"
							value={signer.suffix}
							onChange={suffix => onChange({ suffix })}
							disabled={disabled}
						/>
					</div>
					<ChoiceGroup
						label="Role"
						value={signer.role}
						options={ROLE_OPTIONS}
						onChange={role => onChange(role === "witness" ? { role, capacity: null } : { role })}
						disabled={disabled}
						error={at("role")}
					/>
					<TextField
						id={id("email")}
						label="Email"
						type="email"
						value={signer.email}
						onChange={email => onChange({ email })}
						disabled={disabled}
						error={at("email")}
					/>
				</>
			)}
			{signer.role === "client" && renForced ? (
				<p className="text-muted-foreground text-xs">Capacity: Individual (required for REN)</p>
			) : signer.role === "client" ? (
				<ChoiceGroup
					label="Capacity"
					value={signer.capacity}
					options={CAPACITY_OPTIONS}
					onChange={capacity => onChange({ capacity })}
					disabled={disabled}
					error={at("capacity")}
				/>
			) : null}
			<ChoiceGroup
				label="Signing type"
				value={signer.signingType}
				options={SIGNING_TYPE_OPTIONS}
				onChange={signingType =>
					onChange(
						signingType === "to_sign"
							? { signingType, signedAt: "", signedLocation: "" }
							: { signingType }
					)
				}
				disabled={disabled}
				error={at("signingType")}
			/>
			{signer.signingType === "pre_signed" ? (
				<div className="grid gap-3 sm:grid-cols-2">
					<TextField
						id={id("signed-at")}
						label="Date signed"
						type="date"
						value={signer.signedAt}
						onChange={signedAt => onChange({ signedAt })}
						disabled={disabled}
						error={at("signedAt")}
					/>
					<TextField
						id={id("signed-location")}
						label="Location signed"
						value={signer.signedLocation}
						onChange={signedLocation => onChange({ signedLocation })}
						disabled={disabled}
						error={at("signedLocation")}
					/>
				</div>
			) : null}
			{multiple && mode === "hybrid" ? (
				<ChoiceGroup
					label="Signing method"
					value={signer.method}
					options={SINGLE_MODE_OPTIONS}
					onChange={method => onChange({ method })}
					disabled={disabled}
					error={at("method")}
				/>
			) : multiple && mode ? (
				<p className="text-muted-foreground text-xs">Signing method: {modeLabel(mode)}</p>
			) : null}
		</fieldset>
	)
}

export function UploadDocumentDetailsCard({
	index,
	documentName,
	info,
	onInfoChange,
	draft,
	onDraftChange,
	uploader,
	notarizationType,
	lockedMode,
	errors,
	showErrors,
	disabled = false,
	id,
}: {
	index: number
	documentName: string
	info: NotarizationDocumentDetails
	onInfoChange: (value: NotarizationDocumentDetails) => void
	draft: UploadDocumentDraft
	onDraftChange: (value: UploadDocumentDraft) => void
	uploader: UploaderIdentity
	notarizationType: WizardNotarizationType
	/** Find a Notary REN booking: the mode is fixed. */
	lockedMode?: DocumentNotarizationMode | null
	errors: UploadDocumentDraftErrors
	showErrors: boolean
	disabled?: boolean
	id?: string
}) {
	const idPrefix = `upload-doc-${index}-`
	const shown = showErrors ? errors : {}
	const multiple = draft.partyType === "multiple"
	const signers = multiple ? draft.signers : draft.signers.slice(0, 1)
	const updateSigner = (signerIndex: number, patch: Partial<UploadSignerDraft>) =>
		onDraftChange({
			...draft,
			signers: draft.signers.map((signer, i) =>
				i === signerIndex ? { ...signer, ...patch } : signer
			),
		})
	return (
		<Card id={id} aria-label={documentName}>
			<CardHeader>
				<CardTitle className="truncate" title={documentName}>
					{documentName}
				</CardTitle>
				<CardDescription>Details for this document only.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				<NotarizationDocumentInfoFields
					idPrefix={idPrefix}
					value={info}
					onChange={onInfoChange}
					notarizationType={notarizationType}
					disabled={disabled}
					showErrors={showErrors}
				/>
				<ChoiceGroup
					label="Party type"
					value={draft.partyType}
					options={PARTY_TYPE_OPTIONS}
					onChange={partyType => onDraftChange(changePartyType(draft, partyType))}
					disabled={disabled}
					error={shown.partyType}
				/>
				{draft.partyType ? (
					lockedMode ? (
						<p className="text-muted-foreground text-sm">
							Notarization mode: {modeLabel(lockedMode)}
						</p>
					) : (
						<ChoiceGroup
							label="Notarization mode"
							value={draft.mode}
							options={multiple ? MULTI_MODE_OPTIONS : SINGLE_MODE_OPTIONS}
							onChange={mode =>
								onDraftChange({
									...draft,
									mode,
									signers:
										mode === "hybrid"
											? draft.signers
											: draft.signers.map(signer => ({ ...signer, method: null })),
								})
							}
							disabled={disabled}
							error={shown.mode}
						/>
					)
				) : null}
				{draft.partyType
					? signers.map((signer, signerIndex) => (
							<SignerFields
								key={signer.key}
								idPrefix={idPrefix}
								index={signerIndex}
								signer={signer}
								uploader={uploader}
								multiple={multiple}
								mode={draft.mode}
								renForced={signerUsesRen(draft, signer)}
								errors={shown}
								disabled={disabled}
								onChange={patch => updateSigner(signerIndex, patch)}
								onRemove={
									signer.isUploader || draft.signers.length <= 2
										? undefined
										: () =>
												onDraftChange({
													...draft,
													signers: draft.signers.filter((_, i) => i !== signerIndex),
												})
								}
							/>
						))
					: null}
				{multiple && draft.signers.length < MAX_UPLOAD_SIGNERS ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() =>
							onDraftChange({ ...draft, signers: [...draft.signers, createEmptySigner()] })
						}
					>
						Add signer
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
