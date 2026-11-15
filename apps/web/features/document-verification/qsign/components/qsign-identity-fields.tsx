"use client"

import * as React from "react"

import {
	VERIFIER_IDENTITY_ATTESTATION,
	verifierIdentityIssues,
	type VerifierIdentityInput,
	type VerifierType,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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

/** First thing still missing or wrong, or null when the form can be sent. */
export function identityProblem(draft: IdentityDraft): string | null {
	if (!draft.verifierType) return "Choose how you are accessing this document."
	const organization = verifierIdentityIssues({
		verifierType: draft.verifierType,
		organizationName: draft.organizationName,
	})
	if (organization) return organization
	if (!draft.givenName.trim()) return "Enter your given name."
	if (!draft.surname.trim()) return "Enter your surname."
	if (![draft.givenName, draft.middleName, draft.surname].every(part => NAME.test(part))) {
		return "Names can use letters, spaces, periods, hyphens and apostrophes only."
	}
	if (!EMAIL.test(draft.email.trim())) return "Enter a valid email address."
	if (!draft.attest) return "Confirm that the information is accurate."
	return null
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
}

/**
 * "Access Authorization - Verify Your Identity" (SC QR Verification V3, Tier 2): access
 * type, organization or agency, given / middle / surname, email and the accuracy
 * confirmation. Shared by the email-code and the document-password routes.
 */
export function QsignIdentityFields({
	value,
	onChange,
	disabled,
	emailHint,
	beforeEmail,
	prefilled,
}: QsignIdentityFieldsProps) {
	const ids = {
		organization: React.useId(),
		agencies: React.useId(),
		given: React.useId(),
		middle: React.useId(),
		surname: React.useId(),
		email: React.useId(),
		attest: React.useId(),
	}
	const set = <K extends keyof IdentityDraft>(key: K, next: IdentityDraft[K]) =>
		onChange({ ...value, [key]: next })
	const organizationLabel =
		value.verifierType === "government_agency"
			? "Government agency"
			: "Company or organization name"

	return (
		<div className="flex flex-col gap-4">
			<fieldset className="flex flex-col gap-2" disabled={disabled}>
				<legend className="mb-2 text-sm font-medium">I am accessing this document as a</legend>
				<div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Access type">
					{ACCESS_TYPES.map(option => (
						<Button
							key={option.value}
							type="button"
							size="sm"
							role="radio"
							aria-checked={value.verifierType === option.value}
							variant={value.verifierType === option.value ? "default" : "outline"}
							onClick={() => set("verifierType", option.value)}
						>
							{option.label}
						</Button>
					))}
				</div>
			</fieldset>

			{value.verifierType && value.verifierType !== "private_individual" ? (
				<div className="flex flex-col gap-2">
					<Label htmlFor={ids.organization}>{organizationLabel}</Label>
					<Input
						id={ids.organization}
						autoComplete="organization"
						maxLength={160}
						disabled={disabled}
						list={value.verifierType === "government_agency" ? ids.agencies : undefined}
						placeholder={
							value.verifierType === "government_agency"
								? "e.g. Land Transportation Office"
								: "e.g. ABC Lending Corporation"
						}
						value={value.organizationName}
						onChange={event => set("organizationName", event.target.value)}
					/>
					{value.verifierType === "government_agency" ? (
						<>
							<datalist id={ids.agencies}>
								{PH_AGENCIES.map(agency => (
									<option key={agency} value={agency} />
								))}
							</datalist>
							<p className="text-muted-foreground text-xs">
								Pick from the list or type the agency and office.
							</p>
						</>
					) : null}
				</div>
			) : null}

			<fieldset className="flex flex-col gap-2" disabled={disabled}>
				<legend className="mb-2 text-sm font-medium">Please enter your full name</legend>
				<div className="grid gap-3 sm:grid-cols-3">
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={ids.given} className="text-xs">
							Given name
						</Label>
						<Input
							id={ids.given}
							autoComplete="given-name"
							maxLength={80}
							value={value.givenName}
							onChange={event => set("givenName", event.target.value)}
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={ids.middle} className="text-xs">
							Middle name <span className="text-muted-foreground font-normal">(optional)</span>
						</Label>
						<Input
							id={ids.middle}
							autoComplete="additional-name"
							maxLength={80}
							value={value.middleName}
							onChange={event => set("middleName", event.target.value)}
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={ids.surname} className="text-xs">
							Surname
						</Label>
						<Input
							id={ids.surname}
							autoComplete="family-name"
							maxLength={80}
							value={value.surname}
							onChange={event => set("surname", event.target.value)}
						/>
					</div>
				</div>
				{prefilled ? (
					<p className="text-muted-foreground text-xs">
						Filled in from your {brand.name} account. Change anything that is not right.
					</p>
				) : null}
			</fieldset>

			{beforeEmail}

			<div className="flex flex-col gap-2">
				<Label htmlFor={ids.email}>Email address</Label>
				<Input
					id={ids.email}
					type="email"
					autoComplete="email"
					maxLength={254}
					disabled={disabled}
					value={value.email}
					onChange={event => set("email", event.target.value)}
				/>
				{emailHint ? <p className="text-muted-foreground text-xs">{emailHint}</p> : null}
			</div>

			<div className="flex items-start gap-2">
				<Checkbox
					id={ids.attest}
					checked={value.attest}
					disabled={disabled}
					onCheckedChange={checked => set("attest", checked === true)}
					className="mt-0.5"
				/>
				<Label htmlFor={ids.attest} className="text-sm font-normal leading-snug">
					{VERIFIER_IDENTITY_ATTESTATION}.
				</Label>
			</div>
		</div>
	)
}
