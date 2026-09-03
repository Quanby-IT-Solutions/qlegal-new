"use client"

import { sessionParticipantRolesFromSignerRoles, type SessionSignerRole } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import type { SignerPayload, WitnessPayload } from "../lib/fixtures"
import { isWitnessFieldComplete, witnessesFormValid } from "./quicksign-witness-editor"

const EMPTY_SIGNER: WitnessPayload = { email: "", firstName: "", lastName: "" }

export function quoteEditableSignerSlots(roles: SessionSignerRole[]): {
	additionalPrincipalCount: number
	additionalEnpCount: number
	witnessCount: number
	principalCount: number
	enpCount: number
	total: number
} {
	const { principalCount, witnessCount, enpCount } = sessionParticipantRolesFromSignerRoles(roles)
	return {
		total: roles.length,
		principalCount,
		witnessCount,
		enpCount,
		additionalPrincipalCount: Math.max(0, principalCount - 1),
		additionalEnpCount: Math.max(0, enpCount - 1),
	}
}

export function witnessSlotsFromQuoteRoles(roles: SessionSignerRole[]): number {
	return quoteEditableSignerSlots(roles).witnessCount
}

export function quoteSignerRoleSummary(roles: SessionSignerRole[]): {
	total: number
	principalCount: number
	witnessCount: number
	enpCount: number
} {
	const slots = quoteEditableSignerSlots(roles)
	return {
		total: slots.total,
		principalCount: slots.principalCount,
		witnessCount: slots.witnessCount,
		enpCount: slots.enpCount,
	}
}

export function formatQuoteSignerRoleSummary(roles: SessionSignerRole[]): string {
	const { total, principalCount, witnessCount, enpCount } = quoteSignerRoleSummary(roles)
	if (principalCount === 0) {
		const witnessPart = witnessCount === 1 ? "1 witness" : `${witnessCount} witnesses`
		if (witnessCount === 0)
			return `${total} session signer from your quote — ENP only (client already signed).`
		return `${total} session signers from your quote — ENP and ${witnessPart}.`
	}
	const clientPart = principalCount === 1 ? "1 client" : `${principalCount} clients`
	const witnessPart = witnessCount === 1 ? "1 witness" : `${witnessCount} witnesses`
	const enpPart = enpCount === 1 ? "1 ENP" : `${enpCount} ENPs`
	return `${total} signers from your quote — ${enpPart}, ${clientPart}, ${witnessPart}.`
}

export function padSignersToCount(signers: WitnessPayload[], count: number): WitnessPayload[] {
	const next = signers.slice(0, count)
	while (next.length < count) {
		next.push({ ...EMPTY_SIGNER })
	}
	return next
}

export function padWitnessesToCount(witnesses: WitnessPayload[], count: number): WitnessPayload[] {
	return padSignersToCount(witnesses, count)
}

export function quoteSignersFormValid(signers: WitnessPayload[]): boolean {
	return witnessesFormValid(signers)
}

export function quoteSignersMatchQuoteCounts(
	args: {
		additionalPrincipals: WitnessPayload[]
		additionalEnps: WitnessPayload[]
		witnesses: WitnessPayload[]
	},
	roles: SessionSignerRole[]
): boolean {
	const slots = quoteEditableSignerSlots(roles)
	const editableTotal =
		slots.additionalPrincipalCount + slots.additionalEnpCount + slots.witnessCount
	if (editableTotal === 0) return true

	const groups = [
		{ items: args.additionalPrincipals, expected: slots.additionalPrincipalCount },
		{ items: args.additionalEnps, expected: slots.additionalEnpCount },
		{ items: args.witnesses, expected: slots.witnessCount },
	]

	return groups.every(
		({ items, expected }) =>
			items.length === expected &&
			(expected === 0 || (items.every(isWitnessFieldComplete) && quoteSignersFormValid(items)))
	)
}

export function witnessesMatchQuoteCount(
	witnesses: WitnessPayload[],
	roles: SessionSignerRole[]
): boolean {
	return quoteSignersMatchQuoteCounts(
		{ additionalPrincipals: [], additionalEnps: [], witnesses },
		roles
	)
}

function LockedSignerBlock({
	label,
	signer,
	idPrefix,
}: {
	label: string
	signer: SignerPayload
	idPrefix: string
}) {
	const name = [signer.firstName, signer.lastName].filter(Boolean).join(" ").trim()
	return (
		<div className="bg-muted/20 space-y-1 rounded-md border border-dashed p-2.5">
			<p className="text-[11px] font-medium">{label}</p>
			<p className="text-muted-foreground text-[11px] leading-snug">
				{name || signer.email || "—"}
				{signer.email ? ` (${signer.email})` : null}
			</p>
			<p className="text-muted-foreground text-[10px]">From your session — not editable here.</p>
			<Input id={`${idPrefix}-locked-email`} type="hidden" value={signer.email} readOnly />
		</div>
	)
}

function singularSignerSectionTitle(title: string): string {
	if (title === "Witnesses") return "Witness"
	if (title === "Additional clients") return "Additional client"
	if (title === "Additional ENPs") return "Additional ENP"
	return title
}

function EditableSignerFields({
	title,
	signers,
	disabled,
	idPrefix,
	fieldKey,
	onChange,
}: {
	title: string
	signers: WitnessPayload[]
	disabled?: boolean
	idPrefix: string
	fieldKey: string
	onChange: (next: WitnessPayload[]) => void
}) {
	function updateSigner(index: number, patch: Partial<WitnessPayload>) {
		onChange(signers.map((s, i) => (i === index ? { ...s, ...patch } : s)))
	}

	return (
		<div className="space-y-2">
			<p className="text-xs font-medium">{title}</p>
			{signers.map((signer, index) => (
				<div key={`${fieldKey}-${index}`} className="bg-muted/30 space-y-2 rounded-md border p-2.5">
					<p className="text-[11px] font-medium">
						{singularSignerSectionTitle(title)} {index + 1}
					</p>
					<div className="space-y-1">
						<Label htmlFor={`${idPrefix}-${fieldKey}-email-${index}`} className="text-[11px]">
							Email
						</Label>
						<Input
							id={`${idPrefix}-${fieldKey}-email-${index}`}
							type="email"
							className="h-8 text-xs"
							placeholder="signer@example.com"
							value={signer.email}
							disabled={disabled}
							onChange={e => updateSigner(index, { email: e.target.value })}
						/>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="space-y-1">
							<Label htmlFor={`${idPrefix}-${fieldKey}-first-${index}`} className="text-[11px]">
								First name
							</Label>
							<Input
								id={`${idPrefix}-${fieldKey}-first-${index}`}
								className="h-8 text-xs"
								value={signer.firstName}
								disabled={disabled}
								onChange={e => updateSigner(index, { firstName: e.target.value })}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={`${idPrefix}-${fieldKey}-last-${index}`} className="text-[11px]">
								Last name
							</Label>
							<Input
								id={`${idPrefix}-${fieldKey}-last-${index}`}
								className="h-8 text-xs"
								value={signer.lastName}
								disabled={disabled}
								onChange={e => updateSigner(index, { lastName: e.target.value })}
							/>
						</div>
					</div>
				</div>
			))}
		</div>
	)
}

interface IenQuoteSignerFieldsProps {
	sessionSignerRoles: SessionSignerRole[]
	sessionEnp: SignerPayload
	primaryPrincipal: SignerPayload
	additionalPrincipals: WitnessPayload[]
	additionalEnps: WitnessPayload[]
	witnesses: WitnessPayload[]
	disabled?: boolean
	hideRoleSummary?: boolean
	idPrefix?: string
	onAdditionalPrincipalsChange: (next: WitnessPayload[]) => void
	onAdditionalEnpsChange: (next: WitnessPayload[]) => void
	onWitnessesChange: (next: WitnessPayload[]) => void
}

export function IenQuoteSignerFields({
	sessionSignerRoles,
	sessionEnp,
	primaryPrincipal,
	additionalPrincipals,
	additionalEnps,
	witnesses,
	disabled = false,
	hideRoleSummary = false,
	idPrefix = "ien-signer",
	onAdditionalPrincipalsChange,
	onAdditionalEnpsChange,
	onWitnessesChange,
}: IenQuoteSignerFieldsProps) {
	const slots = quoteEditableSignerSlots(sessionSignerRoles)
	const roleSummary = formatQuoteSignerRoleSummary(sessionSignerRoles)
	const editableCount =
		slots.additionalPrincipalCount + slots.additionalEnpCount + slots.witnessCount

	return (
		<div className="space-y-3">
			{hideRoleSummary ? null : (
				<p className="text-muted-foreground text-[11px] leading-snug">{roleSummary}</p>
			)}
			<p className="text-muted-foreground text-[11px] leading-snug">
				Enter invite emails for each quote slot below. Signers can create a QLegal account (client
				or ENP) with that address when they sign.
			</p>

			<LockedSignerBlock label="ENP (you)" signer={sessionEnp} idPrefix={`${idPrefix}-enp`} />
			{slots.principalCount > 0 ? (
				<LockedSignerBlock
					label="Client 1 (review principal)"
					signer={primaryPrincipal}
					idPrefix={`${idPrefix}-principal`}
				/>
			) : (
				<div className="bg-muted/20 space-y-1 rounded-md border border-dashed p-2.5">
					<p className="text-[11px] font-medium">Client (already signed)</p>
					<p className="text-muted-foreground text-[11px] leading-snug">
						{[primaryPrincipal.firstName, primaryPrincipal.lastName]
							.filter(Boolean)
							.join(" ")
							.trim() ||
							primaryPrincipal.email ||
							"Review principal"}
						{primaryPrincipal.email ? ` (${primaryPrincipal.email})` : null}
					</p>
					<p className="text-muted-foreground text-[10px]">
						Signature was affixed before this session — not a session signer.
					</p>
				</div>
			)}

			{slots.additionalEnpCount > 0 ? (
				<EditableSignerFields
					title="Additional ENPs"
					signers={additionalEnps}
					disabled={disabled}
					idPrefix={idPrefix}
					fieldKey="enp"
					onChange={onAdditionalEnpsChange}
				/>
			) : null}

			{slots.additionalPrincipalCount > 0 ? (
				<EditableSignerFields
					title="Additional clients"
					signers={additionalPrincipals}
					disabled={disabled}
					idPrefix={idPrefix}
					fieldKey="client"
					onChange={onAdditionalPrincipalsChange}
				/>
			) : null}

			{slots.witnessCount > 0 ? (
				<EditableSignerFields
					title="Witnesses"
					signers={witnesses}
					disabled={disabled}
					idPrefix={idPrefix}
					fieldKey="witness"
					onChange={onWitnessesChange}
				/>
			) : null}

			{editableCount === 0 ? (
				<p className="text-muted-foreground text-[11px] leading-snug">
					No extra signer details are required for this quote.
				</p>
			) : null}
		</div>
	)
}
