"use client"

import * as React from "react"
import { ArrowDown01Icon, ArrowUp01Icon, Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { notarialActRequiresUnsigned, type DocumentNotarizationMode } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { InfoHelp } from "@/core/components/field-help"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { FUTURE_DATE_ERROR, isFutureDateKey, manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"

import type { WizardNotarizationType } from "../lib/constants"
import type { NotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	applyDocumentSigningStatus,
	changePartyType,
	createEmptySigner,
	firstVisibleSignerIndex,
	setUploaderNotSigner,
	setUploaderNotSignerForClient,
	setUploadSignerCount,
	signerDisplayNumber,
	signerPatchForAccountPick,
	signerPatchForClearedAccount,
	signerPatchForPendingInvite,
	signerPatchForTypedEmail,
	signerUsesRen,
	UPLOAD_SIGNER_COUNT_MAX,
	uploaderDisplayName,
	uploadSignerCount,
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
	return (
		<InfoHelp
			label={`About ${label}`}
			className="focus-visible:ring-ring absolute top-1 right-0 size-11 rounded-md outline-none hover:bg-transparent focus-visible:ring-2"
		>
			{description}
		</InfoHelp>
	)
}

/** Info button beside a heading; tap shows the note (compact mobile layout). */
function InlineHelp({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<InfoHelp
			label={label}
			className="focus-visible:ring-ring rounded-md outline-none hover:bg-transparent focus-visible:ring-2"
		>
			{children}
		</InfoHelp>
	)
}
/** "Online (REN)" → ["Online", "(REN)"] for the two-line segmented buttons. */
function splitOptionLabel(label: string): [string, string | null] {
	const match = /^(.*?)\s*(\([^)]*\))$/.exec(label)
	return match ? [match[1]!, match[2]!] : [label, null]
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
	segmented = false,
	labelHelp,
	labelClassName,
}: {
	/** `data-guide-field` for the guided upload. */
	anchor?: string
	/** Below md: both options on one row, without the per-option help button. */
	mobileRow?: boolean
	/**
	 * Compact mobile layout: every option on one row as a segmented button (no radio dot or
	 * per-option help), the parenthesised part on a second line.
	 */
	segmented?: boolean
	/** Compact mobile layout: a note behind an info button beside the label. */
	labelHelp?: string
	labelClassName?: string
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
			{labelHelp ? (
				<div className="flex items-center gap-1">
					<p id={`${baseId}-label`} className={cn("text-sm font-medium", labelClassName)}>
						{label}
					</p>
					<InlineHelp label={`About: ${label}`}>{labelHelp}</InlineHelp>
				</div>
			) : (
				<p id={`${baseId}-label`} className={cn("text-sm font-medium", labelClassName)}>
					{label}
				</p>
			)}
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
				className={cn(
					"grid gap-2 sm:grid-cols-2",
					mobileRow && "max-md:grid-cols-2",
					segmented && (options.length === 3 ? "grid-cols-3 gap-1.5" : "grid-cols-2 gap-1.5")
				)}
			>
				{options.map(option => {
					const selected = value === option.value
					const optionId = `${baseId}-${option.value}`
					const [optionMain, optionSub] = splitOptionLabel(option.label)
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
									segmented &&
										"min-h-10 items-center justify-center px-1 py-1.5 text-center text-xs leading-tight font-semibold",
									selected
										? "border-primary bg-primary/5 ring-primary ring-1"
										: error
											? "border-destructive bg-background hover:bg-muted/50"
											: "border-border bg-background hover:bg-muted/50",
									segmented &&
										selected &&
										"border-primary bg-primary/8 text-primary border-[1.5px] ring-0"
								)}
							>
								{segmented ? (
									<span id={`${optionId}-label`} className="block">
										{optionMain}
										{optionSub ? (
											<>
												{" "}
												<span
													className={cn(
														"block text-[10.5px] font-medium",
														selected ? "text-primary" : "text-muted-foreground"
													)}
												>
													{optionSub}
												</span>
											</>
										) : null}
									</span>
								) : (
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
								)}
							</button>
							{option.helper ? (
								<>
									<span id={`${optionId}-helper`} className="sr-only">
										{option.helper}
									</span>
									{segmented ? null : mobileRow ? (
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
	className,
	labelClassName,
	placeholder,
}: {
	className?: string
	labelClassName?: string
	placeholder?: string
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
			className={cn(
				alignRows ? "grid min-w-0 gap-1.5 sm:row-span-4 sm:grid-rows-subgrid" : "space-y-1.5",
				className
			)}
			data-guide-field={anchor}
		>
			<Label htmlFor={id} className={labelClassName}>
				{label}
			</Label>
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
				placeholder={placeholder}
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
	segmented = false,
	label,
}: {
	/** Replaces the default question (client upload asks once for the whole document). */
	label?: string
	/** Compact mobile layout: the two answers as one-row segmented buttons. */
	segmented?: boolean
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
						label ??
						(isUploader
							? "Have you already signed this document?"
							: "Has this person already signed the document?")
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
					segmented={segmented}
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
const ROLE_HELPER =
	"Pick Principal if they are a party to the document, or Witness if they only watch the signing."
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
	compact = false,
	open = true,
	onToggle,
	displayNumber,
}: {
	/** "Signer N" as the client counts it; a hidden requester-only uploader row is skipped. */
	displayNumber?: number
	/**
	 * Compact mobile layout: an accordion row (label, one summary line, chip) and tighter
	 * fields with paired names, one-row choices and info buttons instead of helper text.
	 */
	compact?: boolean
	/** Compact: whether this signer's fields are showing. */
	open?: boolean
	onToggle?: () => void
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
	const heading = signer.isUploader ? "You (signer 1)" : `Signer ${displayNumber ?? index + 1}`
	const namesLocked =
		!signer.isUploader && signer.accountStatus === "linked" && Boolean(signer.accountNamesLocked)
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	const summaryName =
		[signer.firstName, signer.lastName].filter(name => name.trim()).join(" ") ||
		(signer.isUploader ? uploaderDisplayName(uploader) : "")
	const roleLabel =
		signer.isUploader || signer.role === "client"
			? "Principal"
			: signer.role === "witness"
				? "Witness"
				: null
	const identified = Boolean(summaryName || signer.email.trim())
	const summary = !identified
		? "Add email and name"
		: open
			? [summaryName, signer.email.trim()].filter(Boolean).join(" · ")
			: [summaryName || signer.email.trim(), roleLabel].filter(Boolean).join(" · ")
	const middleLabel = compact ? "Middle (optional)" : "Middle name (optional)"
	return (
		<fieldset
			className={cn(
				"border-border/80 min-w-0 space-y-4 rounded-xl border p-3 sm:p-4",
				compact && "bg-background space-y-0 rounded-[14px] p-0 sm:p-0",
				compact && open && "border-[color:color-mix(in_oklab,var(--primary)_35%,var(--border))]"
			)}
			aria-label={signer.isUploader ? "Your details" : heading}
		>
			{compact ? (
				<div className="flex items-center">
					<button
						type="button"
						aria-expanded={open}
						onClick={onToggle}
						className="focus-visible:ring-ring flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-[13px] px-2.5 py-2 text-left outline-none focus-visible:ring-2"
					>
						<span className="min-w-0 flex-1">
							<span className="block text-sm font-semibold">{heading}</span>
							<span className="text-muted-foreground mt-px block truncate text-xs">{summary}</span>
						</span>
						{open && roleLabel ? (
							<span className="text-primary inline-flex h-[22px] shrink-0 items-center rounded-full bg-[color:color-mix(in_oklab,var(--primary)_10%,var(--background))] px-2 text-[11px] font-bold">
								{roleLabel}
							</span>
						) : !open && !identified ? (
							<span className="bg-muted text-muted-foreground inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-[11px] font-bold">
								Needs details
							</span>
						) : null}
						<HugeiconsIcon
							icon={open ? ArrowUp01Icon : ArrowDown01Icon}
							className="text-muted-foreground size-5 shrink-0"
							aria-hidden
						/>
					</button>
					{onRemove ? (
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
					) : null}
				</div>
			) : (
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
			)}
			<div
				data-signer-body={compact ? "" : undefined}
				hidden={compact && !open}
				className={cn("space-y-4", compact && "space-y-2.5 px-2.5 pb-2.5")}
			>
				{signer.isUploader ? (
					<div className={cn("grid gap-3 sm:grid-cols-2", compact && "gap-2.5")}>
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
							<div
								className={cn("space-y-3 sm:col-span-2", compact && "space-y-1.5")}
								data-guide-field={anchor("name")}
							>
								{compact ? (
									<div className="flex items-center gap-1">
										<p className="text-sm font-medium">Legal name</p>
										<InlineHelp label="About your legal name">
											Use your full legal name as it appears on your government ID. Changes here
											also update your profile.
										</InlineHelp>
									</div>
								) : (
									<div className="space-y-1.5">
										<p className="text-sm font-medium">Full legal name</p>
										<p className="text-muted-foreground text-xs">
											Use your full legal name as it appears on your government ID. Changes here
											also update your profile.
										</p>
									</div>
								)}
								<div className={cn("grid gap-3 sm:grid-cols-2", compact && "grid-cols-2 gap-2")}>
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
										// Compact: First | Last, then Middle | Suffix as placeholders.
										className={cn(compact && "order-last")}
										labelClassName={cn(compact && "sr-only")}
										placeholder={compact ? "Middle (optional)" : undefined}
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
										className={cn(compact && "order-last")}
										labelClassName={cn(compact && "sr-only")}
										placeholder={compact ? "Suffix (optional)" : undefined}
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
						{compact ? null : (
							<div className="sm:col-span-2">
								<LockedChoice
									label="Role:"
									value="Principal (locked)"
									reason="You booked this request, so you always sign as a party to the document."
								/>
							</div>
						)}
					</div>
				) : (
					<>
						{accountEmailSearch ? (
							<SignerAccountEmailField
								id={id("email")}
								helper={
									compact
										? ""
										: signer.accountStatus === "pending_invite"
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
						<div
							className={cn("grid gap-3 sm:grid-cols-2", compact && "grid-cols-2 gap-2")}
							data-guide-field={anchor("name")}
						>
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
								label={middleLabel}
								value={signer.middleName}
								onChange={middleName => onChange({ middleName })}
								readOnly={namesLocked}
								disabled={disabled}
								className={cn(compact && "order-last")}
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
								className={cn(compact && "order-last")}
							/>
							{namesLocked ? (
								<p
									className={cn(
										"text-muted-foreground text-xs sm:col-span-2",
										compact && "order-last col-span-2"
									)}
								>
									Filled in from their {brand.shortName} account. To use a different person, choose
									Change signer.
								</p>
							) : null}
						</div>
						<ChoiceGroup
							label="What is this person's role?"
							helper={compact ? undefined : ROLE_HELPER}
							labelHelp={compact ? ROLE_HELPER : undefined}
							segmented={compact}
							value={signer.role}
							options={ROLE_OPTIONS}
							onChange={role => onChange(role === "witness" ? { role, capacity: null } : { role })}
							disabled={disabled}
							error={at("role")}
							anchor={anchor("role")}
						/>
					</>
				)}
				{compact && (signer.isUploader || (signer.role === "client" && renForced)) ? (
					<p className="text-muted-foreground text-xs leading-snug">
						{signer.isUploader ? (
							<>
								<b className="text-foreground font-semibold">Role:</b> Principal (locked)
							</>
						) : null}
						{signer.isUploader && signer.role === "client" && renForced ? " · " : null}
						{signer.role === "client" && renForced ? (
							<>
								<b className="text-foreground font-semibold">Signing for:</b>{" "}
								{signer.isUploader ? "Myself" : "Themselves"}
							</>
						) : null}
					</p>
				) : null}
				{signer.role === "client" && renForced ? (
					compact ? null : (
						<LockedChoice
							label="Signing for:"
							value={
								signer.isUploader
									? "Myself (individual, locked)"
									: "Themselves (individual, locked)"
							}
							reason="Online (REN) notarization only allows signing in your own name, so signing for someone else isn't available here."
						/>
					)
				) : signer.role === "client" ? (
					<ChoiceGroup
						label={
							signer.isUploader ? "Who are you signing for?" : "Who is this person signing for?"
						}
						segmented={compact}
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
					segmented={compact}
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
						segmented={compact}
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
			</div>
		</fieldset>
	)
}

/**
 * Client upload: one signer, with only what the notary needs to invite them: name and
 * email. Role and capacity default to principal / individual when saved (the notary can
 * change both on the quote), and "already signed?" is asked once for the whole document.
 */
function ClientSignerRow({
	idPrefix,
	index,
	displayNumber,
	signer,
	uploader,
	uploaderNameEditable,
	accountEmailSearch,
	otherSignerEmails,
	guideKey,
	errors,
	disabled,
	onChange,
	onRemove,
	showMethod,
}: {
	idPrefix: string
	/** Position in `draft.signers`, which error keys use. */
	index: number
	displayNumber: number
	signer: UploadSignerDraft
	uploader: UploaderIdentity
	uploaderNameEditable: boolean
	accountEmailSearch: boolean
	otherSignerEmails: ReadonlyArray<string>
	guideKey?: string
	errors: UploadDocumentDraftErrors
	disabled: boolean
	onChange: (patch: Partial<UploadSignerDraft>) => void
	onRemove?: () => void
	/** Hybrid documents: each signer picks Online or In person. */
	showMethod: boolean
}) {
	const at = (field: string) => errors[`signers.${index}.${field}`]
	const id = (field: string) => `${idPrefix}signer-${index}-${field}`
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	const heading = signer.isUploader ? `Signer ${displayNumber} (you)` : `Signer ${displayNumber}`
	const namesLocked =
		!signer.isUploader && signer.accountStatus === "linked" && Boolean(signer.accountNamesLocked)
	const removeLabel = `Remove signer ${displayNumber}`
	return (
		<fieldset
			className="border-border/80 min-w-0 space-y-4 rounded-xl border p-3 sm:p-4"
			aria-label={signer.isUploader ? "Your details" : `Signer ${displayNumber}`}
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<legend className="text-sm font-semibold">{heading}</legend>
				{onRemove ? (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={onRemove}
						disabled={disabled}
						aria-label={removeLabel}
						className="text-destructive hover:bg-destructive/10 hover:text-destructive size-11 shrink-0"
					>
						<HugeiconsIcon icon={Cancel01Icon} className="size-5" />
					</Button>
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
						<div className="space-y-1.5 sm:col-span-2" data-guide-field={anchor("name")}>
							<p className="text-muted-foreground text-xs">
								Use your full legal name as it appears on your government ID. Changes here also
								update your profile.
							</p>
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
									id={id("last-name")}
									label="Last name"
									value={signer.lastName}
									onChange={lastName => onChange({ lastName })}
									disabled={disabled}
									error={at("lastName")}
								/>
							</div>
						</div>
					) : (
						<div className="sm:col-span-2">
							<TextField
								id={id("name")}
								label="Full legal name"
								value={uploaderDisplayName(uploader)}
								readOnly
								disabled={disabled}
								anchor={anchor("name")}
							/>
							<p className="text-muted-foreground mt-1.5 text-xs">
								Filled in from your account. To change it, update your profile.
							</p>
						</div>
					)}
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
							id={id("last-name")}
							label="Last name"
							value={signer.lastName}
							onChange={lastName => onChange({ lastName })}
							readOnly={namesLocked}
							disabled={disabled}
							error={at("lastName")}
						/>
						{namesLocked ? (
							<p className="text-muted-foreground text-xs sm:col-span-2">
								Filled in from their {brand.shortName} account. To use a different person, choose
								Change signer.
							</p>
						) : null}
					</div>
				</>
			)}
			{showMethod ? (
				<ChoiceGroup
					label="How will this signer join?"
					value={signer.method}
					options={SIGNER_METHOD_OPTIONS}
					onChange={method => onChange({ method })}
					disabled={disabled}
					error={at("method")}
					anchor={anchor("method")}
				/>
			) : null}
		</fieldset>
	)
}

/**
 * Client upload: "I am not a signer" (unticked by default, so the uploader is Signer 1;
 * ticked saves the uploader as requester-only) and the number of signers, which adds or
 * removes signer rows.
 */
function SignerCountFields({
	idPrefix,
	draft,
	onDraftChange,
	disabled,
	error,
	anchor,
	notSignerAnchor,
}: {
	idPrefix: string
	draft: UploadDocumentDraft
	onDraftChange: (value: UploadDocumentDraft) => void
	disabled: boolean
	error?: string
	anchor?: string
	notSignerAnchor?: string
}) {
	const count = uploadSignerCount(draft)
	const notSigner = Boolean(draft.uploaderNotSigner)
	const minimum = 1
	const setCount = (next: number) => onDraftChange(setUploadSignerCount(draft, next))
	return (
		<div className="space-y-4">
			<label
				htmlFor={`${idPrefix}-not-signer`}
				data-guide-field={notSignerAnchor}
				className={cn(
					"border-primary/30 bg-primary/5 flex min-h-14 w-full cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3.5",
					notSigner && "border-primary bg-primary/10 ring-primary/30 ring-1",
					disabled && "cursor-not-allowed opacity-60"
				)}
			>
				<Checkbox
					id={`${idPrefix}-not-signer`}
					checked={notSigner}
					disabled={disabled}
					onCheckedChange={value =>
						onDraftChange(setUploaderNotSignerForClient(draft, value === true))
					}
					aria-labelledby={`${idPrefix}-not-signer-label`}
					aria-describedby={`${idPrefix}-not-signer-help`}
					className="mt-0.5 size-5"
				/>
				<span className="min-w-0 space-y-1">
					<span
						id={`${idPrefix}-not-signer-label`}
						className="block text-sm leading-snug font-semibold"
					>
						I am not a signer
					</span>
					<span
						id={`${idPrefix}-not-signer-help`}
						className="text-muted-foreground block text-xs leading-relaxed"
					>
						Uploading for someone else? Tick this if you won&apos;t sign. You won&apos;t need to
						join the session.
					</span>
				</span>
			</label>
			<div className="space-y-1.5" data-guide-field={anchor}>
				<Label id={`${idPrefix}signer-count-label`}>Number of signers</Label>
				<p id={`${idPrefix}signer-count-help`} className="text-muted-foreground text-xs">
					{notSigner
						? "Count everyone who signs this document. You are not counted."
						: "Count yourself and everyone else who signs this document."}
				</p>
				<div
					role="group"
					aria-labelledby={`${idPrefix}signer-count-label`}
					aria-describedby={
						error
							? `${idPrefix}signer-count-help ${idPrefix}signer-count-error`
							: `${idPrefix}signer-count-help`
					}
					aria-invalid={error ? true : undefined}
					className="flex items-center gap-3"
				>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 rounded-xl text-lg"
						disabled={disabled || count <= minimum}
						onClick={() => setCount(count - 1)}
						aria-label="Fewer signers"
					>
						−
					</Button>
					<output
						aria-live="polite"
						className="min-w-10 text-center text-lg font-semibold tabular-nums"
					>
						{count > 0 ? count : "—"}
					</output>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 rounded-xl text-lg"
						disabled={disabled || count >= UPLOAD_SIGNER_COUNT_MAX}
						onClick={() => setCount(count + 1)}
						aria-label="More signers"
					>
						+
					</Button>
				</div>
				<FieldError id={`${idPrefix}signer-count-error`} message={error} />
			</div>
		</div>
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
	copySources,
	onCopyFrom,
	clientMinimal = false,
}: {
	/**
	 * Client upload: the notary sets the notarial act and document type on the quote. The
	 * card asks only for the purpose, "I'm one of the signers", the number of signers and
	 * each signer's details.
	 */
	clientMinimal?: boolean
	/** Other documents this card can copy its details from. Hidden when empty. */
	copySources?: ReadonlyArray<{ id: string; label: string }>
	/** One-shot copy of another document's details into this one. */
	onCopyFrom?: (sourceId: string) => void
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
	const mustBeUnsigned = clientMinimal ? false : notarialActRequiresUnsigned(info.notarizationType)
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
	const isMobile = useIsMobile()
	/** Create transaction below md: signers as a one-open-at-a-time accordion, compact fields. */
	const compact = mobileFlat && isMobile
	/** Open signer in the compact accordion; null means the first, "" means none. */
	const [openSignerKey, setOpenSignerKey] = React.useState<string | null>(null)
	const openKey = openSignerKey ?? signers[0]?.key ?? ""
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
				{copySources && copySources.length > 0 && onCopyFrom ? (
					<div className="min-w-0 space-y-1.5">
						<Label htmlFor={`${idPrefix}copy-from`}>Copy details from another document</Label>
						<select
							id={`${idPrefix}copy-from`}
							value=""
							disabled={disabled}
							onChange={event => {
								const sourceId = event.target.value
								if (sourceId) onCopyFrom(sourceId)
							}}
							aria-describedby={`${idPrefix}copy-from-help`}
							className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-11 w-full min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50"
						>
							<option value="">Choose a document…</option>
							{copySources.map(source => (
								<option key={source.id} value={source.id}>
									{source.label}
								</option>
							))}
						</select>
						<p id={`${idPrefix}copy-from-help`} className="text-muted-foreground text-xs">
							{clientMinimal
								? "Copies the purpose, who signs, meeting mode and signers. You can undo it."
								: "Copies the notarial act, document type, purpose, who signs, meeting mode and signers. You can undo it."}
						</p>
					</div>
				) : null}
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
					hideNotarialDetails={clientMinimal}
				/>
				{clientMinimal ? (
					<SignerCountFields
						idPrefix={idPrefix}
						draft={draft}
						onDraftChange={onDraftChange}
						disabled={disabled}
						error={shown.partyType ?? shown.signers}
						anchor={anchor("party")}
						notSignerAnchor={anchor("not-signer")}
					/>
				) : (
					<label
						htmlFor={`${idPrefix}-not-signer`}
						data-guide-field={anchor("not-signer")}
						className={cn(
							"border-primary/30 bg-primary/5 flex min-h-14 w-full cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3.5",
							draft.uploaderNotSigner && "border-primary bg-primary/10 ring-primary/30 ring-1",
							disabled && "cursor-not-allowed opacity-60"
						)}
					>
						<Checkbox
							id={`${idPrefix}-not-signer`}
							checked={Boolean(draft.uploaderNotSigner)}
							disabled={disabled}
							onCheckedChange={value => onDraftChange(setUploaderNotSigner(draft, value === true))}
							aria-describedby={`${idPrefix}-not-signer-help`}
							className="mt-0.5 size-5"
						/>
						<span className="min-w-0 space-y-1">
							<span className="block text-sm leading-snug font-semibold">
								I&apos;m not a signer of this document
							</span>
							<span
								id={`${idPrefix}-not-signer-help`}
								className="text-muted-foreground block text-xs leading-relaxed"
							>
								Uploading for someone else? Check this if you won&apos;t sign. You won&apos;t need
								to join the session.
							</span>
						</span>
					</label>
				)}
				{draft.uploaderNotSigner || clientMinimal ? null : (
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
				)}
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
								multiple && !compact
									? "Choose Hybrid if some signers join online and others in person."
									: undefined
							}
							labelHelp={
								multiple && compact
									? "Choose Hybrid if some signers join online and others in person."
									: undefined
							}
							labelClassName={cn(compact && "text-[15px] font-semibold")}
							segmented={compact}
							value={draft.mode}
							options={
								multiple && !draft.uploaderNotSigner ? MULTI_MODE_OPTIONS : SINGLE_MODE_OPTIONS
							}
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
				{clientMinimal && draft.partyType ? (
					<SignerSigningStatusFields
						idPrefix={`${idPrefix}signing-`}
						isUploader
						label={
							draft.uploaderNotSigner
								? "Has this document already been signed?"
								: "Have you already signed this document?"
						}
						value={signers[Math.max(0, firstVisibleSignerIndex(draft))]!}
						onChange={patch => onDraftChange(applyDocumentSigningStatus(draft, patch))}
						disabled={disabled}
						unsignedOnly={mustBeUnsigned}
						anchors={
							guideKey
								? { signed: `${guideKey}-signed`, details: `${guideKey}-signed-details` }
								: undefined
						}
						errors={{
							signingType:
								shown[`signers.${Math.max(0, firstVisibleSignerIndex(draft))}.signingType`],
							signedAt: shown[`signers.${Math.max(0, firstVisibleSignerIndex(draft))}.signedAt`],
							signedLocation:
								shown[`signers.${Math.max(0, firstVisibleSignerIndex(draft))}.signedLocation`],
						}}
					/>
				) : null}
				{draft.partyType
					? signers.map((signer, signerIndex) =>
							signer.isUploader && draft.uploaderNotSigner ? null : clientMinimal ? (
								<ClientSignerRow
									key={signer.key}
									idPrefix={idPrefix}
									index={signerIndex}
									displayNumber={signerDisplayNumber(draft, signerIndex)}
									signer={signer}
									uploader={uploader}
									uploaderNameEditable={uploaderNameEditable}
									accountEmailSearch={accountEmailSearch}
									otherSignerEmails={[
										...(uploader.email ? [uploader.email] : []),
										...draft.signers
											.filter(
												(other, otherIndex) => otherIndex !== signerIndex && !other.isUploader
											)
											.map(other => other.email),
									]}
									guideKey={guideKey ? `${guideKey}-s${signerIndex}` : undefined}
									errors={shown}
									disabled={disabled}
									onChange={patch => updateSigner(signerIndex, patch)}
									showMethod={multiple && draft.mode === "hybrid"}
									onRemove={
										signer.isUploader || uploadSignerCount(draft) <= 1
											? undefined
											: () =>
													onDraftChange(
														setUploadSignerCount(
															{
																...draft,
																partyType: "multiple",
																signers: draft.signers.filter((_, i) => i !== signerIndex),
															},
															uploadSignerCount(draft) - 1
														)
													)
									}
								/>
							) : (
								<SignerFields
									key={signer.key}
									idPrefix={idPrefix}
									index={signerIndex}
									displayNumber={signerDisplayNumber(draft, signerIndex)}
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
											.filter(
												(other, otherIndex) => otherIndex !== signerIndex && !other.isUploader
											)
											.map(other => other.email),
									]}
									guideKey={guideKey ? `${guideKey}-s${signerIndex}` : undefined}
									compact={compact}
									open={!compact || signer.key === openKey}
									onToggle={() => setOpenSignerKey(signer.key === openKey ? "" : signer.key)}
									errors={shown}
									disabled={disabled}
									onChange={patch => updateSigner(signerIndex, patch)}
									onRemove={
										signer.isUploader ||
										draft.signers.length <= 2 ||
										(clientMinimal && uploadSignerCount(draft) <= 1)
											? undefined
											: () =>
													onDraftChange({
														...draft,
														signers: draft.signers.filter((_, i) => i !== signerIndex),
													})
									}
								/>
							)
						)
					: null}
				{multiple && !clientMinimal ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() => {
							const added = createEmptySigner()
							onDraftChange({ ...draft, signers: [...draft.signers, added] })
							setOpenSignerKey(added.key)
						}}
						className={cn(compact && "text-primary h-8")}
					>
						Add another signer
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
