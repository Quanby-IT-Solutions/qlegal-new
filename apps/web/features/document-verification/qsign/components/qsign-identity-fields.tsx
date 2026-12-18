"use client"

import * as React from "react"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	VERIFIER_IDENTITY_ATTESTATION,
	verifierIdentityIssues,
	type VerifierIdentityInput,
	type VerifierType,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"

/** "I am accessing this document as a:" (SC QR Verification V3, Tier 2). */
const ACCESS_TYPES: Array<{ value: VerifierType; label: string }> = [
	{ value: "private_individual", label: "Private Individual" },
	{ value: "company", label: "Private Company / Organization" },
	{ value: "government_agency", label: "Government Agency" },
]

/** Display label for a declared access type (History and trail). */
export function accessTypeLabel(type: VerifierType): string {
	return ACCESS_TYPES.find(option => option.value === type)?.label ?? type
}

/** Suggestions only: any agency name can be typed. */
const PH_AGENCIES = [
	"Land Transportation Office (LTO)",
	"Land Registration Authority (LRA)",
	"Registry of Deeds",
	"Bureau of Internal Revenue (BIR)",
	"Department of Foreign Affairs (DFA)",
	"Philippine Statistics Authority (PSA)",
	"National Bureau of Investigation (NBI)",
	"Philippine National Police (PNP)",
	"Bureau of Immigration (BI)",
	"Securities and Exchange Commission (SEC)",
	"Department of Trade and Industry (DTI)",
	"Department of Justice (DOJ)",
	"Social Security System (SSS)",
	"Government Service Insurance System (GSIS)",
	"Pag-IBIG Fund (HDMF)",
	"PhilHealth",
	"Supreme Court of the Philippines",
	"Office of the Ombudsman",
	"Local Government Unit (LGU)",
]

/** What the "Verify Your Identity" form holds while it is being filled in. */
export type IdentityDraft = {
	verifierType: VerifierType | null
	organizationName: string
	givenName: string
	middleName: string
	surname: string
	email: string
	attest: boolean
}

export type IdentityFieldKey =
	| "verifierType"
	| "organizationName"
	| "givenName"
	| "middleName"
	| "surname"
	| "email"
	| "attest"

export type IdentityErrors = Partial<Record<IdentityFieldKey, string>>

export const IDENTITY_FIELD_LABELS: Record<IdentityFieldKey, string> = {
	verifierType: "Access type",
	organizationName: "Agency or organization",
	givenName: "Given name",
	middleName: "Middle name",
	surname: "Surname",
	email: "Email address",
	attest: "Confirmation",
}

export const EMPTY_IDENTITY: IdentityDraft = {
	verifierType: null,
	organizationName: "",
	givenName: "",
	middleName: "",
	surname: "",
	email: "",
	attest: false,
}

const NAME = /^[\p{L}\p{M} .'’-]*$/u
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Validates ALL fields at once and returns a map of field key -> inline error message. */
export function identityErrors(draft: IdentityDraft): IdentityErrors {
	const errors: IdentityErrors = {}
	if (!draft.verifierType) {
		errors.verifierType = "Choose how you are accessing this document."
	} else {
		const organization = verifierIdentityIssues({
			verifierType: draft.verifierType,
			organizationName: draft.organizationName,
		})
		if (organization) {
			errors.organizationName =
				draft.verifierType === "government_agency"
					? "Enter the agency and office."
					: organization
		}
	}

	if (!draft.givenName.trim()) {
		errors.givenName = "Enter your given name."
	} else if (!NAME.test(draft.givenName)) {
		errors.givenName = "Names can use letters, spaces, periods, hyphens and apostrophes only."
	}

	if (draft.middleName && !NAME.test(draft.middleName)) {
		errors.middleName = "Names can use letters, spaces, periods, hyphens and apostrophes only."
	}

	if (!draft.surname.trim()) {
		errors.surname = "Enter your surname."
	} else if (!NAME.test(draft.surname)) {
		errors.surname = "Names can use letters, spaces, periods, hyphens and apostrophes only."
	}

	if (!EMAIL.test(draft.email.trim())) {
		errors.email = "Enter a valid email address, like name@agency.gov.ph."
	}

	if (!draft.attest) {
		errors.attest = "Confirm that the information is accurate."
	}

	return errors
}

/** First thing still missing or wrong, or null when the form can be sent. */
export function identityProblem(draft: IdentityDraft): string | null {
	const all = identityErrors(draft)
	const first = Object.values(all)[0]
	return first ?? null
}

/** The draft as the API takes it; call only when {@link identityProblem} is null. */
export function identityInput(draft: IdentityDraft): VerifierIdentityInput {
	const middleName = draft.middleName.trim()
	const organizationName = draft.organizationName.trim()
	return {
		verifierType: draft.verifierType ?? "private_individual",
		...(draft.verifierType !== "private_individual" && organizationName
			? { organizationName }
			: {}),
		givenName: draft.givenName.trim(),
		...(middleName ? { middleName } : {}),
		surname: draft.surname.trim(),
		email: draft.email.trim(),
		attest: true,
	}
}

/**
 * Signed-in parties: start the form from their account (name split into given / surname,
 * email). Runs once, and only fills fields that are still empty; everything stays editable.
 */
export function useSignedInIdentityPrefill(
	setDraft: React.Dispatch<React.SetStateAction<IdentityDraft>>
) {
	const { data: session } = authClient.useSession()
	const filled = React.useRef(false)
	const name = session?.user?.name?.trim() ?? ""
	const email = session?.user?.email?.trim() ?? ""
	React.useEffect(() => {
		if (filled.current || (!name && !email)) return
		filled.current = true
		const parts = name.split(/\s+/).filter(Boolean)
		const surname = parts.length > 1 ? (parts.pop() ?? "") : ""
		const givenName = parts.join(" ")
		setDraft(current => ({
			...current,
			givenName: current.givenName || givenName,
			surname: current.surname || surname,
			email: current.email || email,
		}))
	}, [name, email, setDraft])
	return Boolean(name || email)
}

function FieldError({ id, message }: { id: string; message?: string }) {
	if (!message) return null
	return (
		<p
			id={id}
			role="alert"
			className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#B3141A]"
		>
			<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4 shrink-0" aria-hidden />
			<span>{message}</span>
		</p>
	)
}

/**
 * Focusable error summary rendered at the top of the form on submit, linking to each invalid field.
 */
export function IdentityErrorSummary({
	errors,
	fieldIds,
	extraItems = [],
	summaryRef,
}: {
	errors: IdentityErrors
	fieldIds: Partial<Record<IdentityFieldKey, string>>
	extraItems?: Array<{ id: string; label: string }>
	summaryRef?: React.RefObject<HTMLDivElement | null>
}) {
	const entries = (Object.keys(errors) as IdentityFieldKey[])
		.filter(key => Boolean(errors[key]))
		.map(key => ({
			id: fieldIds[key] ?? key,
			label: IDENTITY_FIELD_LABELS[key],
		}))
	const items = [...entries, ...extraItems]
	if (items.length === 0) return null

	return (
		<div
			ref={summaryRef}
			role="alert"
			tabIndex={-1}
			className="sc-focus-ring flex items-start gap-3 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-4 py-3.5 text-sm text-[#7A0D11]"
		>
			<HugeiconsIcon
				icon={Alert02Icon}
				strokeWidth={2}
				className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
				aria-hidden
			/>
			<div className="min-w-0">
				<p className="font-bold text-[#B3141A]">
					Fix {items.length} {items.length === 1 ? "field" : "fields"} to continue
				</p>
				<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
					{items.map((item, index) => (
						<React.Fragment key={item.id}>
							{index > 0 ? <span aria-hidden>·</span> : null}
							<a
								href={`#${item.id}`}
								onClick={event => {
									event.preventDefault()
									const el = document.getElementById(item.id)
									el?.focus()
								}}
								className="sc-focus-ring font-semibold text-[#B3141A] underline underline-offset-2"
							>
								{item.label}
							</a>
						</React.Fragment>
					))}
				</div>
			</div>
		</div>
	)
}

interface QsignIdentityFieldsProps {
	value: IdentityDraft
	onChange: (next: IdentityDraft) => void
	disabled?: boolean
	/** Shown under the email field (e.g. where the code goes). */
	emailHint?: React.ReactNode
	/** Rendered between the name and email fields (e.g. the OTP delivery choice). */
	beforeEmail?: React.ReactNode
	/** Account prefill note for signed-in parties. */
	prefilled?: boolean
	/** Inline validation errors keyed by field (shown when submitted or field blurred). */
	errors?: IdentityErrors
	/** Tracks which fields have been blurred (for post-submit / on-blur validation). */
	touched?: Partial<Record<IdentityFieldKey, boolean>>
	/** Whether the user has already attempted to submit the form. */
	submitted?: boolean
	/** Called when a field loses focus so parent can mark it touched. */
	onFieldBlur?: (field: IdentityFieldKey) => void
	/** Optional stable DOM IDs for error-summary anchor linking. */
	fieldIds?: Partial<Record<IdentityFieldKey, string>>
}

/**
 * "Access Authorization - Verify Your Identity" (SC QR Verification V3, Tier 2):
 * 48px full-row radios, organization/agency combobox (19 suggestions, free text allowed),
 * 3 name fields, email, attestation checkbox, and inline multi-field error states.
 */
export function QsignIdentityFields({
	value,
	onChange,
	disabled,
	emailHint,
	beforeEmail,
	prefilled,
	errors = {},
	touched = {},
	submitted = false,
	onFieldBlur,
	fieldIds,
}: QsignIdentityFieldsProps) {
	const autoPrefix = React.useId()
	const ids = {
		verifierType: fieldIds?.verifierType ?? `${autoPrefix}-type`,
		organization: fieldIds?.organizationName ?? `${autoPrefix}-org`,
		agencies: `${autoPrefix}-agencies`,
		given: fieldIds?.givenName ?? `${autoPrefix}-given`,
		middle: fieldIds?.middleName ?? `${autoPrefix}-middle`,
		surname: fieldIds?.surname ?? `${autoPrefix}-surname`,
		email: fieldIds?.email ?? `${autoPrefix}-email`,
		attest: fieldIds?.attest ?? `${autoPrefix}-attest`,
	}

	const visibleError = (field: IdentityFieldKey) =>
		submitted || touched[field] ? errors[field] : undefined

	const set = <K extends keyof IdentityDraft>(key: K, next: IdentityDraft[K]) =>
		onChange({ ...value, [key]: next })

	const organizationLabel =
		value.verifierType === "government_agency"
			? "Agency and office"
			: "Company or organization name"

	const typeErr = visibleError("verifierType")
	const orgErr = visibleError("organizationName")
	const givenErr = visibleError("givenName")
	const middleErr = visibleError("middleName")
	const surnameErr = visibleError("surname")
	const emailErr = visibleError("email")
	const attestErr = visibleError("attest")

	const inputClass = (hasErr?: string) =>
		cn(
			"sc-focus-ring min-h-12 rounded-xl border bg-white px-3.5 text-[15px] text-[#3A3F4B] placeholder:text-[#6B7280]",
			hasErr ? "border-2 border-[#B3141A]" : "border-[#64748B]"
		)

	return (
		<div className="flex flex-col gap-5">
			{/* Access Type — 48px full-row radios inside real fieldset/legend */}
			<fieldset
				className="flex flex-col gap-2 border-0 p-0"
				disabled={disabled}
				aria-describedby={typeErr ? `${ids.verifierType}-err` : undefined}
			>
				<legend className="mb-2 text-sm font-bold text-[#0B2A68]">
					I am accessing this document as a: <span className="text-[#B3141A]">*</span>
				</legend>
				<div className="grid gap-2">
					{ACCESS_TYPES.map((option, index) => {
						const checked = value.verifierType === option.value
						return (
							<label
								key={option.value}
								className={cn(
									"sc-focus-ring flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 font-semibold text-[#3A3F4B] transition-colors has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-[#2F6BFF]",
									checked
										? "border-[#0B2A68] bg-[#F3F6FB] text-[#0B2A68]"
										: typeErr
											? "border-[#B3141A] bg-white"
											: "border-[#D6DCE8] bg-white hover:border-[#0B2A68]/50",
									disabled && "cursor-not-allowed opacity-60"
								)}
							>
								<input
									id={index === 0 ? ids.verifierType : undefined}
									type="radio"
									name={`${autoPrefix}-access-type`}
									value={option.value}
									checked={checked}
									disabled={disabled}
									onChange={() => set("verifierType", option.value)}
									onBlur={() => onFieldBlur?.("verifierType")}
									className="sr-only"
								/>
								<span
									aria-hidden
									className={cn(
										"inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-2",
										checked ? "border-[#0B2A68]" : "border-[#64748B]"
									)}
								>
									{checked ? <span className="size-2.5 rounded-full bg-[#0B2A68]" /> : null}
								</span>
								<span>{option.label}</span>
							</label>
						)
					})}
				</div>
				<FieldError id={`${ids.verifierType}-err`} message={typeErr} />
			</fieldset>

			{/* Organization / Government Agency */}
			{value.verifierType && value.verifierType !== "private_individual" ? (
				<div className="flex flex-col">
					<Label htmlFor={ids.organization} className="mb-1.5 text-sm font-bold text-[#0B2A68]">
						{organizationLabel} <span className="text-[#B3141A]">*</span>
					</Label>
					<Input
						id={ids.organization}
						autoComplete="organization"
						maxLength={160}
						disabled={disabled}
						list={value.verifierType === "government_agency" ? ids.agencies : undefined}
						placeholder={
							value.verifierType === "government_agency"
								? "e.g. Land Transportation Office (LTO) – Quezon City"
								: "e.g. ABC Lending Corporation"
						}
						value={value.organizationName}
						onChange={event => set("organizationName", event.target.value)}
						onBlur={() => onFieldBlur?.("organizationName")}
						aria-invalid={orgErr ? true : undefined}
						aria-describedby={
							[
								value.verifierType === "government_agency" ? `${ids.organization}-hint` : null,
								orgErr ? `${ids.organization}-err` : null,
							]
								.filter(Boolean)
								.join(" ") || undefined
						}
						className={inputClass(orgErr)}
					/>
					{value.verifierType === "government_agency" ? (
						<>
							<datalist id={ids.agencies}>
								{PH_AGENCIES.map(agency => (
									<option key={agency} value={agency} />
								))}
							</datalist>
							<p id={`${ids.organization}-hint`} className="mt-1.5 text-[13px] text-[#5B6170]">
								Pick from the list or type the agency and office.
							</p>
						</>
					) : null}
					<FieldError id={`${ids.organization}-err`} message={orgErr} />
				</div>
			) : null}

			{/* Full Name (3 fields) */}
			<fieldset className="flex flex-col border-0 p-0" disabled={disabled}>
				<legend className="mb-2 text-sm font-bold text-[#0B2A68]">
					Please enter your full name <span className="text-[#B3141A]">*</span>
				</legend>
				<div className="grid gap-3 sm:grid-cols-3">
					<div className="flex flex-col">
						<Label htmlFor={ids.given} className="mb-1 text-[13px] font-semibold text-[#3A3F4B]">
							Given name <span className="text-[#B3141A]">*</span>
						</Label>
						<Input
							id={ids.given}
							autoComplete="given-name"
							maxLength={80}
							value={value.givenName}
							onChange={event => set("givenName", event.target.value)}
							onBlur={() => onFieldBlur?.("givenName")}
							aria-invalid={givenErr ? true : undefined}
							aria-describedby={givenErr ? `${ids.given}-err` : undefined}
							className={inputClass(givenErr)}
						/>
						<FieldError id={`${ids.given}-err`} message={givenErr} />
					</div>
					<div className="flex flex-col">
						<Label htmlFor={ids.middle} className="mb-1 text-[13px] font-semibold text-[#3A3F4B]">
							Middle name <span className="font-normal text-[#5B6170]">(optional)</span>
						</Label>
						<Input
							id={ids.middle}
							autoComplete="additional-name"
							maxLength={80}
							value={value.middleName}
							onChange={event => set("middleName", event.target.value)}
							onBlur={() => onFieldBlur?.("middleName")}
							aria-invalid={middleErr ? true : undefined}
							aria-describedby={middleErr ? `${ids.middle}-err` : undefined}
							className={inputClass(middleErr)}
						/>
						<FieldError id={`${ids.middle}-err`} message={middleErr} />
					</div>
					<div className="flex flex-col">
						<Label htmlFor={ids.surname} className="mb-1 text-[13px] font-semibold text-[#3A3F4B]">
							Surname <span className="text-[#B3141A]">*</span>
						</Label>
						<Input
							id={ids.surname}
							autoComplete="family-name"
							maxLength={80}
							value={value.surname}
							onChange={event => set("surname", event.target.value)}
							onBlur={() => onFieldBlur?.("surname")}
							aria-invalid={surnameErr ? true : undefined}
							aria-describedby={surnameErr ? `${ids.surname}-err` : undefined}
							className={inputClass(surnameErr)}
						/>
						<FieldError id={`${ids.surname}-err`} message={surnameErr} />
					</div>
				</div>
				{prefilled ? (
					<p className="mt-1.5 text-[13px] text-[#5B6170]">
						Filled in from your {brand.name} account. Change anything that is not right.
					</p>
				) : null}
			</fieldset>

			{beforeEmail}

			{/* Email Address */}
			<div className="flex flex-col">
				<Label htmlFor={ids.email} className="mb-1.5 text-sm font-bold text-[#0B2A68]">
					Email address <span className="text-[#B3141A]">*</span>
				</Label>
				<Input
					id={ids.email}
					type="email"
					autoComplete="email"
					maxLength={254}
					disabled={disabled}
					value={value.email}
					onChange={event => set("email", event.target.value)}
					onBlur={() => onFieldBlur?.("email")}
					aria-invalid={emailErr ? true : undefined}
					aria-describedby={
						[emailHint ? `${ids.email}-hint` : null, emailErr ? `${ids.email}-err` : null]
							.filter(Boolean)
							.join(" ") || undefined
					}
					className={inputClass(emailErr)}
				/>
				{emailHint ? (
					<p id={`${ids.email}-hint`} className="mt-1.5 text-[13px] text-[#5B6170]">
						{emailHint}
					</p>
				) : null}
				<FieldError id={`${ids.email}-err`} message={emailErr} />
			</div>

			{/* Attestation Checkbox */}
			<div className="flex flex-col">
				<div className="flex items-start gap-3">
					<Checkbox
						id={ids.attest}
						checked={value.attest}
						disabled={disabled}
						onCheckedChange={checked => {
							set("attest", checked === true)
							onFieldBlur?.("attest")
						}}
						aria-invalid={attestErr ? true : undefined}
						aria-describedby={attestErr ? `${ids.attest}-err` : undefined}
						className={cn(
							"sc-focus-ring mt-0.5 size-6 rounded-md border-2 data-[state=checked]:border-[#0B2A68] data-[state=checked]:bg-[#0B2A68]",
							attestErr ? "border-[#B3141A]" : "border-[#64748B]"
						)}
					/>
					<Label
						htmlFor={ids.attest}
						className="cursor-pointer text-sm leading-snug font-normal text-[#3A3F4B]"
					>
						<span>
							{VERIFIER_IDENTITY_ATTESTATION}. <span className="text-[#B3141A]">*</span>
						</span>
					</Label>
				</div>
				<FieldError id={`${ids.attest}-err`} message={attestErr} />
			</div>
		</div>
	)
}
