"use client"

import * as React from "react"
import { Cancel01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { notarialActRequiresUnsigned, type DocumentNotarizationMode } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { FUTURE_DATE_ERROR, isFutureDateKey, manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"

import type { WizardNotarizationType } from "../lib/constants"
import type { NotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	changePartyType,
	createEmptySigner,
	signerPatchForAccountPick,
	signerPatchForClearedAccount,
	signerPatchForPendingInvite,
	signerPatchForTypedEmail,
	signerUsesRen,
	uploaderDisplayName,
	type UploadDocumentDraft,
	type UploadDocumentDraftErrors,
	type UploaderIdentity,
	type UploadSignerDraft,
} from "../lib/upload-document-draft"
import {
	MOBILE_FLAT_CARD,
	NotarizationDocumentInfoFields,
} from "./notarization-request-details-step"
import { SignerAccountEmailField } from "./signer-account-email-field"

interface ChoiceOption<T extends string> {
	value: T
	label: string
	/** One plain line saying what the choice means and when to pick it. */
	helper?: string
}

function ChoiceHelp({ label, description }: { label: string; description: string }) {
	const [open, setOpen] = React.useState(false)
	return (
		<Tooltip open={open} onOpenChange={setOpen}>
			<TooltipTrigger
				type="button"
				aria-label={`About ${label}`}
				onClick={() => setOpen(true)}
				className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1 right-0 flex size-11 items-center justify-center rounded-md outline-none focus-visible:ring-2"
			>
				<HugeiconsIcon icon={InformationCircleIcon} className="size-4" />
			</TooltipTrigger>
			<TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] text-sm leading-relaxed">
				{description}
			</TooltipContent>
		</Tooltip>
	)
}

/**
 * A radio group of option cards; one group per question so labels can repeat per signer.
 * Nothing is preselected: `value` starts as null until the user picks (FEAT-034).
 */
function ChoiceGroup<T extends string>({
	label,
	helper,
	value,
	options,
	onChange,
	disabled,
	error,
	anchor,
	mobileRow = false,
}: {
	/** `data-guide-field` for the guided upload. */
	anchor?: string
	/** Below md: both options on one row, without the per-option help button. */
	mobileRow?: boolean
	label: string
	helper?: string
	value: T | null
	options: ReadonlyArray<ChoiceOption<T>>
	onChange: (value: T) => void
	disabled?: boolean
	error?: string
}) {
	const baseId = React.useId()
	const helperId = helper ? `${baseId}-helper` : undefined
	const errorId = error ? `${baseId}-error` : undefined
	return (
		<div className="space-y-1.5" data-guide-field={anchor}>
			<p id={`${baseId}-label`} className="text-sm font-medium">
				{label}
			</p>
			{helper ? (
				<p id={helperId} className="text-muted-foreground text-xs">
					{helper}
				</p>
			) : null}
			<div
				role="radiogroup"
				aria-labelledby={`${baseId}-label`}
				aria-describedby={[helperId, errorId].filter(Boolean).join(" ") || undefined}
				aria-invalid={error ? true : undefined}
				className={cn("grid gap-2 sm:grid-cols-2", mobileRow && "max-md:grid-cols-2")}
			>
				{options.map(option => {
					const selected = value === option.value
					const optionId = `${baseId}-${option.value}`
					return (
						<div key={option.value} className="relative flex">
							<button
								type="button"
								role="radio"
								aria-checked={selected}
								aria-labelledby={`${optionId}-label`}
								aria-describedby={option.helper ? `${optionId}-helper` : undefined}
								disabled={disabled}
								onClick={() => onChange(option.value)}
								className={cn(
									"flex min-h-11 w-full flex-col items-start gap-0.5 rounded-lg border py-2 pr-12 pl-3 text-left text-sm transition-colors",
									"focus-visible:ring-ring focus-visible:ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
									"disabled:cursor-not-allowed disabled:opacity-60",
									mobileRow && "max-md:justify-center max-md:pr-3",
									selected
										? "border-primary bg-primary/5 ring-primary ring-1"
										: error
											? "border-destructive bg-background hover:bg-muted/50"
											: "border-border bg-background hover:bg-muted/50"
								)}
							>
								<span id={`${optionId}-label`} className="flex items-center gap-2 font-medium">
									<span
										aria-hidden="true"
										className={cn(
											"flex size-4 shrink-0 items-center justify-center rounded-full border",
											selected ? "border-primary" : "border-foreground/50"
										)}
									>
										{selected ? <span className="bg-primary size-2 rounded-full" /> : null}
									</span>
									{option.label}
								</span>
							</button>
							{option.helper ? (
								<>
									<span id={`${optionId}-helper`} className="sr-only">
										{option.helper}
									</span>
									{mobileRow ? (
										<span className="max-md:hidden">
											<ChoiceHelp label={option.label} description={option.helper} />
										</span>
									) : (
										<ChoiceHelp label={option.label} description={option.helper} />
									)}
								</>
							) : null}
						</div>
					)
				})}
			</div>
			<FieldError id={errorId} message={error} />
		</div>
	)
}

/** Read-only answer for a choice a rule has already made, with the reason inline. */
function LockedChoice({ label, value, reason }: { label: string; value: string; reason: string }) {
	return (
		<div className="bg-muted/40 space-y-0.5 rounded-lg border border-dashed px-3 py-2">
			<p className="text-sm">
				<span className="font-medium">{label}</span> {value}
			</p>
			<p className="text-muted-foreground text-xs">{reason}</p>
		</div>
	)
}

function FieldError({ message, id }: { message?: string; id?: string }) {
	if (!message) return null
	return (
		<p id={id} className="text-destructive text-xs font-medium" role="alert">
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
	helper,
	max,
	anchor,
	alignRows = false,
}: {
	alignRows?: boolean
	anchor?: string
	max?: string
	helper?: string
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
		<div
			className={
				alignRows ? "grid min-w-0 gap-1.5 sm:row-span-4 sm:grid-rows-subgrid" : "space-y-1.5"
			}
			data-guide-field={anchor}
		>
			<Label htmlFor={id}>{label}</Label>
			{helper ? (
				<p id={`${id}-helper`} className="text-muted-foreground text-xs">
					{helper}
				</p>
			) : null}
			<Input
				id={id}
				type={type}
				max={max}
				value={value}
				readOnly={readOnly}
				onChange={event => onChange?.(event.target.value)}
				disabled={disabled}
				aria-invalid={error ? true : undefined}
				aria-describedby={
					[helper ? `${id}-helper` : null, error ? `${id}-error` : null]
						.filter(Boolean)
						.join(" ") || undefined
				}
			/>
			<FieldError id={`${id}-error`} message={error} />
		</div>
	)
}

const PARTY_TYPE_OPTIONS = [
	{
		value: "individual",
		label: "Only me (single party)",
		helper: "You are the only person signing this document.",
	},
	{
		value: "multiple",
		label: "Me and others (multiple parties)",
		helper: "Other people sign too, such as co-parties or witnesses.",
	},
] as const
const REN_OPTION = {
	value: "remote",
	label: "Online (REN)",
	helper: "Join by video call from anywhere.",
} as const
const IEN_OPTION = {
	value: "in_person",
	label: "In person (IEN)",
	helper: "Sign the document in the presence of Notary Public in person.",
} as const
const SINGLE_MODE_OPTIONS = [REN_OPTION, IEN_OPTION] as const
const MULTI_MODE_OPTIONS = [
	...SINGLE_MODE_OPTIONS,
	{ value: "hybrid", label: "Hybrid", helper: "Some signers join online, others in person." },
] as const
const SIGNER_METHOD_OPTIONS = [
	{ ...REN_OPTION, helper: "This signer joins by video call from anywhere." },
	{ ...IEN_OPTION, helper: "This signer signs in front of the notary at their office." },
] as const
function signingTypeOptions(isUploader: boolean) {
	return isUploader
		? ([
				{
					value: "pre_signed",
					label: "Yes, already signed (pre-signed)",
					helper: "I already signed it. I'll confirm my signature in front of the notary.",
				},
				{
					value: "to_sign",
					label: "No, not yet (for signature)",
					helper: "I'll sign it during the notarization session.",
				},
			] as const)
		: ([
				{
					value: "pre_signed",
					label: "Yes, already signed (pre-signed)",
					helper: "They already signed it and will confirm it in front of the notary.",
				},
				{
					value: "to_sign",
					label: "No, not yet (for signature)",
					helper: "They'll sign it during the notarization session.",
				},
			] as const)
}
export type SignerSigningStatusValue = {
	signingType: "pre_signed" | "to_sign" | null
	signedAt: string
	signedLocation: string
}

/**
 * "Have you already signed this document?" for one signer, with the date and place shown
 * only for pre-signed. Shared by the upload wizard and the replace flows (QUA-266).
 */
export function SignerSigningStatusFields({
	idPrefix,
	isUploader,
	value,
	onChange,
	disabled,
	unsignedOnly = false,
	errors = {},
	anchors,
}: {
	/** Guided upload anchors: the "already signed?" choice and the date/place pair. */
	anchors?: { signed: string; details: string }
	/** Prefix for the date and place input ids; must be unique per signer. */
	idPrefix: string
	isUploader: boolean
	value: SignerSigningStatusValue
	onChange: (patch: Partial<SignerSigningStatusValue>) => void
	disabled?: boolean
	/** Jurat notarial act is signed during the session — hide pre-signed. */
	unsignedOnly?: boolean
	errors?: { signingType?: string; signedAt?: string; signedLocation?: string }
}) {
	return (
		<>
			{unsignedOnly ? null : (
				<ChoiceGroup
					label={
						isUploader
							? "Have you already signed this document?"
							: "Has this person already signed the document?"
					}
					value={value.signingType}
					options={signingTypeOptions(isUploader)}
					onChange={signingType =>
						onChange(
							signingType === "to_sign"
								? { signingType, signedAt: "", signedLocation: "" }
								: { signingType }
						)
					}
					disabled={disabled}
					error={errors.signingType}
					anchor={anchors?.signed}
				/>
			)}
			{value.signingType === "pre_signed" ? (
				<div className="grid gap-3 sm:grid-cols-2" data-guide-field={anchors?.details}>
					<TextField
						alignRows
						id={`${idPrefix}signed-at`}
						label="Date signed"
						helper="The date on the signature."
						type="date"
						max={manilaTodayKey()}
						value={value.signedAt}
						onChange={signedAt => onChange({ signedAt })}
						disabled={disabled}
						error={
							errors.signedAt ?? (isFutureDateKey(value.signedAt) ? FUTURE_DATE_ERROR : undefined)
						}
					/>
					<TextField
						alignRows
						id={`${idPrefix}signed-location`}
						label="Place signed"
						helper="City or municipality where it was signed."
						value={value.signedLocation}
						onChange={signedLocation => onChange({ signedLocation })}
						disabled={disabled}
						error={errors.signedLocation}
					/>
				</div>
			) : null}
		</>
	)
}

function capacityOptions(isUploader: boolean) {
	return isUploader
		? ([
				{
					value: "individual",
					label: "Myself (individual)",
					helper: "I'm signing in my own name.",
				},
				{
					value: "representative",
					label: "Someone else (representative)",
					helper:
						"I'm signing for another person, a company or an organization (for example as an attorney-in-fact or company officer). You may need to show proof of authority, such as an SPA or a board resolution.",
				},
			] as const)
		: ([
				{
					value: "individual",
					label: "Themselves (individual)",
					helper: "They sign in their own name.",
				},
				{
					value: "representative",
					label: "Someone else (representative)",
					helper:
						"They sign for another person, a company or an organization (for example as an attorney-in-fact or company officer). They may need to show proof of authority, such as an SPA or a board resolution.",
				},
			] as const)
}
const ROLE_OPTIONS = [
	{ value: "client", label: "Principal", helper: "Signs the document as a party to it." },
	{ value: "witness", label: "Witness", helper: "Watches the signing and confirms it happened." },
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
	unsignedOnly,
	uploaderNameEditable,
	accountEmailSearch,
	otherSignerEmails,
	guideKey,
}: {
	/** Emails already used by the other signers on this document, for the account search. */
	otherSignerEmails: ReadonlyArray<string>
	/** Guided upload: anchor prefix for this signer (`d0-s0`). */
	guideKey?: string
	/** Jurat document types are signed during the session. */
	unsignedOnly: boolean
	renForced: boolean
	/** Principal self-upload: the client can edit their legal name and save it to their profile. */
	uploaderNameEditable: boolean
	/** Searchable account email for additional parties (QUA-762: client and ENP uploads). */
	accountEmailSearch: boolean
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
	const namesLocked =
		!signer.isUploader && signer.accountStatus === "linked" && Boolean(signer.accountNamesLocked)
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	return (
		<fieldset
			className="border-border/80 min-w-0 space-y-4 rounded-xl border p-3 sm:p-4"
			aria-label={signer.isUploader ? "Your details" : heading}
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<legend className="text-sm font-semibold">{heading}</legend>
				{onRemove ? (
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									type="button"
									variant="ghost"
									size="icon"
									onClick={onRemove}
									disabled={disabled}
									aria-label={`Remove ${heading.toLowerCase()}`}
									className="text-destructive hover:bg-destructive/10 hover:text-destructive size-11 shrink-0"
								>
									<HugeiconsIcon icon={Cancel01Icon} className="size-5" />
								</Button>
							}
						/>
						<TooltipContent className="bg-destructive [&_[data-slot=tooltip-arrow]]:bg-destructive [&_[data-slot=tooltip-arrow]]:fill-destructive text-white">
							Remove {heading.toLowerCase()}
						</TooltipContent>
					</Tooltip>
				) : null}
			</div>
			{signer.isUploader ? (
				<div className="grid gap-3 sm:grid-cols-2">
					<div className="sm:col-span-2">
						<TextField
							id={id("email")}
							label="Email"
							value={signer.email}
							readOnly
							disabled={disabled}
						/>
					</div>
					{uploaderNameEditable ? (
						<div className="space-y-3 sm:col-span-2" data-guide-field={anchor("name")}>
							<div className="space-y-1.5">
								<p className="text-sm font-medium">Full legal name</p>
								<p className="text-muted-foreground text-xs">
									Use your full legal name as it appears on your government ID. Changes here also
									update your profile.
								</p>
							</div>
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
						</div>
					) : (
						<TextField
							id={id("name")}
							label="Full legal name"
							value={uploaderDisplayName(uploader)}
							readOnly
							disabled={disabled}
							anchor={anchor("name")}
						/>
					)}
					{uploaderNameEditable ? null : (
						<p className="text-muted-foreground text-xs sm:col-span-2">
							{
								"Filled in from your account. Make sure it's your full legal name as it appears on your government ID. To change it, update your profile."
							}
						</p>
					)}
					<div className="sm:col-span-2">
						<LockedChoice
							label="Role:"
							value="Principal (locked)"
							reason="You booked this request, so you always sign as a party to the document."
						/>
					</div>
				</div>
			) : (
				<>
					{accountEmailSearch ? (
						<SignerAccountEmailField
							id={id("email")}
							helper={
								signer.accountStatus === "pending_invite"
									? `No ${brand.shortName} account uses this email yet. We'll send their signing invitation here so they can sign up with it.`
									: "We'll send their signing invitation here. Search an existing account, or type a new email."
							}
							value={signer.email}
							onChange={email => onChange(signerPatchForTypedEmail(signer, email))}
							onPickAccount={account => onChange(signerPatchForAccountPick(account))}
							onClearAccount={() => onChange(signerPatchForClearedAccount())}
							onAddAsNewSigner={email => onChange(signerPatchForPendingInvite(email))}
							linked={signer.accountStatus === "linked"}
							pendingInvite={signer.accountStatus === "pending_invite"}
							excludeEmails={otherSignerEmails}
							disabled={disabled}
							error={at("email")}
							anchor={anchor("email")}
						/>
					) : (
						<TextField
							id={id("email")}
							label="Email"
							helper="We'll send their signing invitation here. Use their own email, not yours."
							type="email"
							value={signer.email}
							onChange={email => onChange({ email })}
							disabled={disabled}
							error={at("email")}
							anchor={anchor("email")}
						/>
					)}
					<div className="grid gap-3 sm:grid-cols-2" data-guide-field={anchor("name")}>
						<TextField
							id={id("first-name")}
							label="First name"
							value={signer.firstName}
							onChange={firstName => onChange({ firstName })}
							readOnly={namesLocked}
							disabled={disabled}
							error={at("firstName")}
						/>
						<TextField
							id={id("middle-name")}
							label="Middle name (optional)"
							value={signer.middleName}
							onChange={middleName => onChange({ middleName })}
							readOnly={namesLocked}
							disabled={disabled}
						/>
						<TextField
							id={id("last-name")}
							label="Last name"
							value={signer.lastName}
							onChange={lastName => onChange({ lastName })}
							readOnly={namesLocked}
							disabled={disabled}
							error={at("lastName")}
						/>
						<TextField
							id={id("suffix")}
							label="Suffix (optional)"
							value={signer.suffix}
							onChange={suffix => onChange({ suffix })}
							readOnly={namesLocked}
							disabled={disabled}
						/>
						{namesLocked ? (
							<p className="text-muted-foreground text-xs sm:col-span-2">
								Filled in from their {brand.shortName} account. To use a different person, choose
								Change signer.
							</p>
						) : null}
					</div>
					<ChoiceGroup
						label="What is this person's role?"
						helper="Pick Principal if they are a party to the document, or Witness if they only watch the signing."
						value={signer.role}
						options={ROLE_OPTIONS}
						onChange={role => onChange(role === "witness" ? { role, capacity: null } : { role })}
						disabled={disabled}
						error={at("role")}
						anchor={anchor("role")}
					/>
				</>
			)}
			{signer.role === "client" && renForced ? (
				<LockedChoice
					label="Signing for:"
					value={
						signer.isUploader ? "Myself (individual, locked)" : "Themselves (individual, locked)"
					}
					reason="Online (REN) notarization only allows signing in your own name, so signing for someone else isn't available here."
				/>
			) : signer.role === "client" ? (
				<ChoiceGroup
					label={signer.isUploader ? "Who are you signing for?" : "Who is this person signing for?"}
					value={signer.capacity}
					options={capacityOptions(signer.isUploader)}
					onChange={capacity => onChange({ capacity })}
					disabled={disabled}
					error={at("capacity")}
					anchor={anchor("capacity")}
				/>
			) : null}
			<SignerSigningStatusFields
				idPrefix={id("")}
				isUploader={signer.isUploader}
				value={signer}
				onChange={onChange}
				disabled={disabled}
				unsignedOnly={unsignedOnly}
				anchors={
					guideKey
						? { signed: `${guideKey}-signed`, details: `${guideKey}-signed-details` }
						: undefined
				}
				errors={{
					signingType: at("signingType"),
					signedAt: at("signedAt"),
					signedLocation: at("signedLocation"),
				}}
			/>
			{multiple && mode === "hybrid" ? (
				<ChoiceGroup
					label="How will this signer join?"
					value={signer.method}
					options={SIGNER_METHOD_OPTIONS}
					onChange={method => onChange({ method })}
					disabled={disabled}
					error={at("method")}
					anchor={anchor("method")}
				/>
			) : multiple && mode ? (
				<p className="text-muted-foreground text-xs">
					Joins: {modeLabel(mode)}, set by the notarization mode above.
				</p>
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
	enpName,
	uploaderNameEditable = false,
	accountEmailSearch = true,
	guided = false,
	holdPurposeError = false,
	mobileFlat = false,
}: {
	/**
	 * Create transaction page below md: the fields sit on the page (no card or title; the
	 * documents sheet names the file) and "Who signs" is one row.
	 */
	mobileFlat?: boolean
	/** Guided upload: expose `data-guide-field` anchors (`d{index}…`) on this card's fields. */
	guided?: boolean
	/** Guided upload: hold the Purpose "required" error until the client has left or confirmed the field. */
	holdPurposeError?: boolean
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
	/** Prefills the Copy Request letter when Certified True Copy is selected. */
	enpName?: string | null
	/** Principal self-upload only: the client can edit signer 1's legal name. */
	uploaderNameEditable?: boolean
	/**
	 * Searchable account email on added signers (QUA-762). On by default for the client,
	 * ENP and secretary uploads; pass false for a plain email field.
	 */
	accountEmailSearch?: boolean
}) {
	const idPrefix = `upload-doc-${index}-`
	const guideKey = guided ? `d${index}` : undefined
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	const shown = showErrors ? errors : {}
	const mustBeUnsigned = notarialActRequiresUnsigned(info.notarizationType)
	React.useEffect(() => {
		if (!mustBeUnsigned) return
		const needsReset = draft.signers.some(
			signer =>
				signer.signingType !== "to_sign" || signer.signedAt !== "" || signer.signedLocation !== ""
		)
		if (!needsReset) return
		onDraftChange({
			...draft,
			signers: draft.signers.map(signer =>
				signer.signingType === "to_sign" && !signer.signedAt && !signer.signedLocation
					? signer
					: { ...signer, signingType: "to_sign", signedAt: "", signedLocation: "" }
			),
		})
	}, [draft, mustBeUnsigned, onDraftChange])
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
		<Card
			id={id}
			aria-label={documentName}
			data-guide-field={guideKey}
			className={cn(mobileFlat && MOBILE_FLAT_CARD)}
		>
			<CardHeader className={cn(mobileFlat && "max-md:hidden")}>
				<CardTitle className="truncate" title={documentName}>
					{documentName}
				</CardTitle>
			</CardHeader>
			<CardContent className={cn("space-y-5", mobileFlat && "max-md:space-y-4 max-md:px-0")}>
				<NotarizationDocumentInfoFields
					idPrefix={idPrefix}
					value={info}
					onChange={onInfoChange}
					notarizationType={notarizationType}
					disabled={disabled}
					showErrors={showErrors}
					enpName={enpName}
					guideKey={guideKey}
					holdPurposeError={holdPurposeError}
					mobileFlat={mobileFlat}
				/>
				<ChoiceGroup
					label="Who signs this document?"
					mobileRow={mobileFlat}
					value={draft.partyType}
					options={PARTY_TYPE_OPTIONS}
					onChange={partyType => onDraftChange(changePartyType(draft, partyType))}
					disabled={disabled}
					error={shown.partyType}
					anchor={anchor("party")}
				/>
				{draft.partyType ? (
					lockedMode ? (
						<LockedChoice
							label="How you'll meet the notary:"
							value={`${modeLabel(lockedMode)} (locked)`}
							reason="This booking is for online notarization, so every document uses the same mode."
						/>
					) : (
						<ChoiceGroup
							label="How will you meet the notary?"
							helper={
								multiple
									? "Choose Hybrid if some signers join online and others in person."
									: undefined
							}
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
							anchor={anchor("mode")}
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
								unsignedOnly={mustBeUnsigned}
								uploaderNameEditable={uploaderNameEditable}
								accountEmailSearch={accountEmailSearch}
								otherSignerEmails={[
									...(uploader.email ? [uploader.email] : []),
									...draft.signers
										.filter((other, otherIndex) => otherIndex !== signerIndex && !other.isUploader)
										.map(other => other.email),
								]}
								guideKey={guideKey ? `${guideKey}-s${signerIndex}` : undefined}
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
				{multiple ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() =>
							onDraftChange({ ...draft, signers: [...draft.signers, createEmptySigner()] })
						}
					>
						Add another signer
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
