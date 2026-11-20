"use client"

import {
	nonEnpSessionSignerSlots,
	sessionParticipantRolesFromSignerRoles,
	syncEnpScheduledAtFromNonEnpSigners,
	type SessionSignerRole,
	type SessionSignerSlot,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { DateTimeLocalPicker } from "@/core/components/ui/date-time-picker"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	clampScheduleToNotPast,
	fromDatetimeLocalValue,
	minDatetimeLocalValue,
	toDatetimeLocalValue,
} from "@/features/appointments/components/session-signer-roles-field"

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

/** Slot indexes grouped by role for schedule field binding. */
export function sessionSlotIndexesByRole(slots: SessionSignerSlot[]): {
	enp: number[]
	principal: number[]
	witness: number[]
} {
	const enp: number[] = []
	const principal: number[] = []
	const witness: number[] = []
	for (const [index, slot] of slots.entries()) {
		if (slot.role === "enp") enp.push(index)
		else if (slot.role === "principal") principal.push(index)
		else witness.push(index)
	}
	return { enp, principal, witness }
}

function SignerScheduleField({
	id,
	scheduledAt,
	disabled,
	signed,
	allowAnyTime,
	onChange,
}: {
	id: string
	scheduledAt: string | undefined
	disabled?: boolean
	signed?: boolean
	allowAnyTime?: boolean
	onChange?: (nextIso: string) => void
}) {
	if (HIDE_SCHEDULE_TIMES) {
		return signed ? (
			<p className="text-[0.625rem] font-medium text-emerald-700 dark:text-emerald-400">Signed</p>
		) : null
	}
	const scheduleMin = allowAnyTime ? undefined : minDatetimeLocalValue()
	const value = scheduledAt?.trim() ? toDatetimeLocalValue(scheduledAt) : ""
	return (
		<div className="space-y-1">
			<div className="flex items-center justify-between gap-2">
				<Label htmlFor={id} className="text-muted-foreground text-[0.6875rem]">
					Schedule
				</Label>
				{signed ? (
					<span className="text-[0.625rem] font-medium text-emerald-700 dark:text-emerald-400">
						Signed — locked
					</span>
				) : null}
			</div>
			<DateTimeLocalPicker
				id={id}
				dateLabel={null}
				timeLabel={null}
				ariaLabel="Schedule"
				size="sm"
				disabled={disabled || !onChange}
				min={scheduleMin}
				allowAnyDateRange={allowAnyTime}
				value={value}
				onChange={nextValue => {
					const nextIso = fromDatetimeLocalValue(nextValue)
					onChange?.(allowAnyTime ? nextIso : clampScheduleToNotPast(nextIso))
				}}
			/>
		</div>
	)
}

function LockedSignerBlock({
	label,
	signer,
	idPrefix,
	scheduledAt,
	scheduleEditable,
	signed,
	scheduleFollowsOthers,
	allowAnyScheduleTime,
	onScheduleChange,
}: {
	label: string
	signer: SignerPayload
	idPrefix: string
	scheduledAt?: string
	scheduleEditable?: boolean
	signed?: boolean
	/** IEN: ENP always signs last — no schedule picker; time follows other signers. */
	scheduleFollowsOthers?: boolean
	allowAnyScheduleTime?: boolean
	onScheduleChange?: (nextIso: string) => void
}) {
	const name = [signer.firstName, signer.lastName].filter(Boolean).join(" ").trim()
	return (
		<div className="bg-muted/20 space-y-2 rounded-md border border-dashed p-2.5">
			<p className="text-[0.6875rem] font-medium">{label}</p>
			<p className="text-muted-foreground text-[0.6875rem] leading-snug">
				{name || signer.email || "—"}
				{signer.email ? ` (${signer.email})` : null}
			</p>
			<p className="text-muted-foreground text-[0.625rem]">
				From your session — not editable here.
			</p>
			{HIDE_SCHEDULE_TIMES && scheduleFollowsOthers ? null : scheduleFollowsOthers ? (
				<p className="text-muted-foreground text-[0.625rem] leading-snug">
					Signs last — schedule follows the other signers.
				</p>
			) : scheduledAt !== undefined ? (
				<SignerScheduleField
					id={`${idPrefix}-schedule`}
					scheduledAt={scheduledAt}
					disabled={!scheduleEditable}
					signed={signed}
					allowAnyTime={allowAnyScheduleTime}
					onChange={scheduleEditable ? onScheduleChange : undefined}
				/>
			) : null}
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
	scheduleAts,
	scheduleEditableFlags,
	scheduleSignedFlags,
	allowAnyScheduleTime,
	onScheduleChange,
}: {
	title: string
	signers: WitnessPayload[]
	disabled?: boolean
	idPrefix: string
	fieldKey: string
	onChange: (next: WitnessPayload[]) => void
	scheduleAts?: Array<string | undefined>
	scheduleEditableFlags?: boolean[]
	scheduleSignedFlags?: boolean[]
	allowAnyScheduleTime?: boolean
	onScheduleChange?: (signerIndex: number, nextIso: string) => void
}) {
	function updateSigner(index: number, patch: Partial<WitnessPayload>) {
		onChange(signers.map((s, i) => (i === index ? { ...s, ...patch } : s)))
	}

	return (
		<div className="space-y-2">
			<p className="text-xs font-medium">{title}</p>
			{signers.map((signer, index) => (
				<div key={`${fieldKey}-${index}`} className="bg-muted/30 space-y-2 rounded-md border p-2.5">
					<p className="text-[0.6875rem] font-medium">
						{singularSignerSectionTitle(title)} {index + 1}
					</p>
					<div className="space-y-1">
						<Label htmlFor={`${idPrefix}-${fieldKey}-email-${index}`} className="text-[0.6875rem]">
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
							<Label
								htmlFor={`${idPrefix}-${fieldKey}-first-${index}`}
								className="text-[0.6875rem]"
							>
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
							<Label htmlFor={`${idPrefix}-${fieldKey}-last-${index}`} className="text-[0.6875rem]">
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
					{scheduleAts ? (
						<SignerScheduleField
							id={`${idPrefix}-${fieldKey}-schedule-${index}`}
							scheduledAt={scheduleAts[index]}
							disabled={!scheduleEditableFlags?.[index]}
							signed={scheduleSignedFlags?.[index]}
							allowAnyTime={allowAnyScheduleTime}
							onChange={
								scheduleEditableFlags?.[index] && onScheduleChange
									? next => onScheduleChange(index, next)
									: undefined
							}
						/>
					) : null}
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
	sessionSignerSlots?: SessionSignerSlot[]
	/** When true, pending signers' schedules can be edited (appointment exists). */
	schedulesEditable?: boolean
	/** Existing sessions may be rescheduled to any date/time, including an already-open window. */
	allowAnyScheduleTime?: boolean
	/** Per full slot index: true when that signer already signed (locks schedule). */
	slotSignedByIndex?: boolean[]
	onSessionSignerSlotsChange?: (next: SessionSignerSlot[]) => void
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
	sessionSignerSlots,
	schedulesEditable = false,
	allowAnyScheduleTime = false,
	slotSignedByIndex,
	onSessionSignerSlotsChange,
	onAdditionalPrincipalsChange,
	onAdditionalEnpsChange,
	onWitnessesChange,
}: IenQuoteSignerFieldsProps) {
	const slots = quoteEditableSignerSlots(sessionSignerRoles)
	const roleSummary = formatQuoteSignerRoleSummary(sessionSignerRoles)
	const editableCount =
		slots.additionalPrincipalCount + slots.additionalEnpCount + slots.witnessCount
	const scheduleSlots = sessionSignerSlots ?? []
	const indexes = sessionSlotIndexesByRole(scheduleSlots)
	const hideEnpSchedule = nonEnpSessionSignerSlots(scheduleSlots).length > 0

	function updateSlotSchedule(slotIndex: number, nextIso: string) {
		if (!onSessionSignerSlotsChange || !scheduleSlots.length) return
		const next = scheduleSlots.map((slot, index) =>
			index === slotIndex ? { ...slot, scheduledAt: nextIso } : slot
		)
		onSessionSignerSlotsChange(hideEnpSchedule ? syncEnpScheduledAtFromNonEnpSigners(next) : next)
	}

	function scheduleEditableAt(slotIndex: number | undefined): boolean {
		if (slotIndex === null || slotIndex === undefined) return false
		// Identity fields may lock after links/principal sign; schedules stay editable until that signer signs.
		if (!schedulesEditable) return false
		if (slotSignedByIndex?.[slotIndex]) return false
		if (hideEnpSchedule && scheduleSlots[slotIndex]?.role === "enp") return false
		return Boolean(onSessionSignerSlotsChange)
	}

	function scheduleSignedAt(slotIndex: number | undefined): boolean {
		if (slotIndex === null || slotIndex === undefined) return false
		return Boolean(slotSignedByIndex?.[slotIndex])
	}

	return (
		<div className="space-y-3">
			{hideRoleSummary ? null : (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">{roleSummary}</p>
			)}
			<p className="text-muted-foreground text-[0.6875rem] leading-snug">
				Enter invite emails for each quote slot below. Signers can create a {brand.shortName}{" "}
				account (client or ENP) with that address when they sign.
			</p>
			{hideEnpSchedule && !HIDE_SCHEDULE_TIMES ? (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">
					You always sign last — set schedules for clients and witnesses only.
				</p>
			) : null}

			<LockedSignerBlock
				label="ENP (you)"
				signer={sessionEnp}
				idPrefix={`${idPrefix}-enp`}
				scheduledAt={
					hideEnpSchedule
						? undefined
						: indexes.enp[0] !== null && indexes.enp[0] !== undefined
							? scheduleSlots[indexes.enp[0]!]?.scheduledAt
							: undefined
				}
				scheduleFollowsOthers={hideEnpSchedule}
				scheduleEditable={scheduleEditableAt(indexes.enp[0])}
				signed={scheduleSignedAt(indexes.enp[0])}
				allowAnyScheduleTime={allowAnyScheduleTime}
				onScheduleChange={
					indexes.enp[0] !== null && indexes.enp[0] !== undefined
						? next => updateSlotSchedule(indexes.enp[0]!, next)
						: undefined
				}
			/>
			{slots.principalCount > 0 ? (
				<LockedSignerBlock
					label="Client 1 (review principal)"
					signer={primaryPrincipal}
					idPrefix={`${idPrefix}-principal`}
					scheduledAt={
						indexes.principal[0] !== null && indexes.principal[0] !== undefined
							? scheduleSlots[indexes.principal[0]!]?.scheduledAt
							: undefined
					}
					scheduleEditable={scheduleEditableAt(indexes.principal[0])}
					signed={scheduleSignedAt(indexes.principal[0])}
					allowAnyScheduleTime={allowAnyScheduleTime}
					onScheduleChange={
						indexes.principal[0] !== null && indexes.principal[0] !== undefined
							? next => updateSlotSchedule(indexes.principal[0]!, next)
							: undefined
					}
				/>
			) : (
				<div className="bg-muted/20 space-y-1 rounded-md border border-dashed p-2.5">
					<p className="text-[0.6875rem] font-medium">Client (already signed)</p>
					<p className="text-muted-foreground text-[0.6875rem] leading-snug">
						{[primaryPrincipal.firstName, primaryPrincipal.lastName]
							.filter(Boolean)
							.join(" ")
							.trim() ||
							primaryPrincipal.email ||
							"Review principal"}
						{primaryPrincipal.email ? ` (${primaryPrincipal.email})` : null}
					</p>
					<p className="text-muted-foreground text-[0.625rem]">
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
					scheduleAts={
						hideEnpSchedule
							? undefined
							: indexes.enp.slice(1).map(i => scheduleSlots[i]?.scheduledAt)
					}
					scheduleEditableFlags={
						hideEnpSchedule ? undefined : indexes.enp.slice(1).map(i => scheduleEditableAt(i))
					}
					scheduleSignedFlags={
						hideEnpSchedule ? undefined : indexes.enp.slice(1).map(i => scheduleSignedAt(i))
					}
					allowAnyScheduleTime={allowAnyScheduleTime}
					onScheduleChange={
						hideEnpSchedule
							? undefined
							: (signerIndex, next) => {
									const slotIndex = indexes.enp[signerIndex + 1]
									if (slotIndex !== null && slotIndex !== undefined)
										updateSlotSchedule(slotIndex, next)
								}
					}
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
					scheduleAts={indexes.principal.slice(1).map(i => scheduleSlots[i]?.scheduledAt)}
					scheduleEditableFlags={indexes.principal.slice(1).map(i => scheduleEditableAt(i))}
					scheduleSignedFlags={indexes.principal.slice(1).map(i => scheduleSignedAt(i))}
					allowAnyScheduleTime={allowAnyScheduleTime}
					onScheduleChange={(signerIndex, next) => {
						const slotIndex = indexes.principal[signerIndex + 1]
						if (slotIndex !== null && slotIndex !== undefined) updateSlotSchedule(slotIndex, next)
					}}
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
					scheduleAts={indexes.witness.map(i => scheduleSlots[i]?.scheduledAt)}
					scheduleEditableFlags={indexes.witness.map(i => scheduleEditableAt(i))}
					scheduleSignedFlags={indexes.witness.map(i => scheduleSignedAt(i))}
					allowAnyScheduleTime={allowAnyScheduleTime}
					onScheduleChange={(signerIndex, next) => {
						const slotIndex = indexes.witness[signerIndex]
						if (slotIndex !== null && slotIndex !== undefined) updateSlotSchedule(slotIndex, next)
					}}
				/>
			) : null}

			{editableCount === 0 ? (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">
					No extra signer details are required for this quote.
				</p>
			) : null}
		</div>
	)
}
