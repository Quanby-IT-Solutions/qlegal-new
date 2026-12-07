"use client"

import * as React from "react"

import {
	areSignerSchedulesShared,
	clampPreSignedSessionSignerCount,
	defaultPreSignedSessionSignerRoles,
	defaultSessionSignerRoles,
	earliestSessionSignerScheduledAt,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	migrateSessionSignerSlotsToSigningMode,
	nonEnpSessionSignerSlots,
	PRE_SIGNED_SESSION_SIGNER_COUNT_MIN,
	queuedSigningOrderIndexes,
	resizeSessionSignerRoles,
	rolesFromSessionSignerSlots,
	sessionSignerSlotsFromRoles,
	sessionUsesVideoMeeting,
	syncEnpScheduledAtFromNonEnpSigners,
	validateSessionSignerSlots,
	type AppointmentSessionMode,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SessionSigningMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { DateTimeLocalPicker } from "@/core/components/ui/date-time-picker"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { HIDE_SCHEDULE_TIMES, scheduleSlotsNow } from "@/core/lib/schedule-visibility"
import { TakenSchedulesForDay } from "@/features/appointments/components/taken-schedules-for-day"
import { useHideSendQuoteMobileHints } from "@/features/document-review/lib/send-quote-mobile-hints"

const LIVE_SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - EXPECTED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => EXPECTED_SESSION_SIGNER_COUNT_MIN + index
)

const PRE_SIGNED_SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - PRE_SIGNED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => PRE_SIGNED_SESSION_SIGNER_COUNT_MIN + index
)

const LIVE_ROLE_OPTIONS: { value: SessionSignerRole; label: string }[] = [
	{ value: "enp", label: "ENP (you)" },
	{ value: "principal", label: "Client (principal)" },
	{ value: "witness", label: "Witness" },
]

const PRE_SIGNED_ROLE_OPTIONS: { value: SessionSignerRole; label: string }[] = [
	{ value: "enp", label: "ENP (you)" },
	{ value: "witness", label: "Witness" },
]

function liveSignerOptionLabel(count: number): string {
	if (count === 2) return "2 — you and the principal only"
	return `${count} signers`
}

function preSignedSignerOptionLabel(count: number): string {
	if (count === 1) return "1 — ENP only (client already signed)"
	if (count === 2) return "2 — ENP and 1 principal"
	return `${count} signers during session`
}

function roleLabel(role: SessionSignerRole, signingMode: SessionSigningMode): string {
	const options = signingMode === "pre_signed" ? PRE_SIGNED_ROLE_OPTIONS : LIVE_ROLE_OPTIONS
	return options.find(option => option.value === role)?.label ?? role
}

function withFixedEnpRole(roles: SessionSignerRole[]): SessionSignerRole[] {
	if (roles.length === 0) return roles
	return roles.map((role, index) => (index === 0 ? "enp" : role))
}

export function defaultSignerScheduledAt(from: Date = new Date()): string {
	const next = new Date(from)
	next.setMinutes(0, 0, 0)
	next.setHours(next.getHours() + 1)
	return next.toISOString()
}

export function defaultSessionSignerSlots(
	signingMode: SessionSigningMode = "live",
	scheduledAt: string = defaultSignerScheduledAt()
): SessionSignerSlot[] {
	const roles =
		signingMode === "pre_signed"
			? defaultPreSignedSessionSignerRoles()
			: defaultSessionSignerRoles()
	return sessionSignerSlotsFromRoles(roles, scheduledAt)
}

function resizeRolesForMode(
	current: SessionSignerRole[] | undefined,
	count: number,
	signingMode: SessionSigningMode
): SessionSignerRole[] {
	if (signingMode === "pre_signed") {
		const target = clampPreSignedSessionSignerCount(count)
		const base =
			current?.length && current[0] === "enp"
				? current.filter(role => role !== "principal")
				: defaultPreSignedSessionSignerRoles(target)
		if (base.length === target) return base
		if (base.length < target) {
			return [
				...base,
				...Array.from({ length: target - base.length }, () => "witness" as SessionSignerRole),
			]
		}
		return base.slice(0, target)
	}
	return withFixedEnpRole(resizeSessionSignerRoles(current, count))
}

function resizeSlotsForMode(
	current: SessionSignerSlot[] | undefined,
	count: number,
	signingMode: SessionSigningMode,
	fallbackScheduledAt: string
): SessionSignerSlot[] {
	const roles = resizeRolesForMode(
		current?.map(slot => slot.role),
		count,
		signingMode
	)
	return roles.map((role, index) => ({
		role,
		scheduledAt: current?.[index]?.scheduledAt?.trim() || fallbackScheduledAt,
	}))
}

export function toDatetimeLocalValue(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return ""
	const pad = (value: number) => String(value).padStart(2, "0")
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDatetimeLocalValue(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return date.toISOString()
}

/** Local datetime-local string for the earliest selectable schedule (now). */
export function minDatetimeLocalValue(from: Date = new Date()): string {
	return toDatetimeLocalValue(from.toISOString())
}

/** Clamp ISO schedule to now when the picker returns a past time. */
export function clampScheduleToNotPast(iso: string, now: Date = new Date()): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	if (date.getTime() < now.getTime()) return now.toISOString()
	return date.toISOString()
}

/** One meeting time for a shared room: the earliest non-ENP slot, else the first slot. */
function sharedMeetingTime(slots: SessionSignerSlot[], fallback: string): string {
	const nonEnp = nonEnpSessionSignerSlots(slots)
	return earliestSessionSignerScheduledAt(nonEnp.length > 0 ? nonEnp : slots) || fallback
}

export function SessionSignerRolesField({
	id = "session-signer-roles",
	value,
	onChange,
	disabled,
	signingMode = "live",
	sessionMode,
	sharedSchedule = false,
	signerNames,
	showTakenSchedules = false,
	excludeReviewId,
	addSignerButtons = false,
}: {
	addSignerButtons?: boolean
	id?: string
	value: SessionSignerSlot[]
	onChange: (next: SessionSignerSlot[]) => void
	disabled?: boolean
	signingMode?: SessionSigningMode
	/** When remote/hybrid (REN) or in-person (IEN), ENP schedule is derived — they sign last. */
	sessionMode?: AppointmentSessionMode
	/** Shared-room REN: one schedule for every signer on this document. */
	sharedSchedule?: boolean
	/** Optional display names aligned to stored slot indexes (ENP, client, witnesses). */
	signerNames?: Array<string | null | undefined>
	/** Send Quote: show taken/busy holds for the selected Manila day. */
	showTakenSchedules?: boolean
	/** Exclude this review's own proposed slots from the taken list. */
	excludeReviewId?: string | null
}) {
	const hideHelpers = useHideSendQuoteMobileHints()
	const isPreSigned = signingMode === "pre_signed"
	const minCount = isPreSigned
		? PRE_SIGNED_SESSION_SIGNER_COUNT_MIN
		: EXPECTED_SESSION_SIGNER_COUNT_MIN
	const fallbackScheduledAt =
		value.find(slot => slot.scheduledAt.trim())?.scheduledAt || defaultSignerScheduledAt()
	const slots =
		value.length >= minCount
			? value.filter(slot => !isPreSigned || slot.role !== "principal")
			: defaultSessionSignerSlots(signingMode, fallbackScheduledAt)
	const validationMessage = validateSessionSignerSlots(
		HIDE_SCHEDULE_TIMES ? scheduleSlotsNow(slots) : slots,
		signingMode,
		{ sharedSchedule: Boolean(sharedSchedule) }
	)
	const baseCountOptions = isPreSigned
		? PRE_SIGNED_SIGNER_COUNT_OPTIONS
		: LIVE_SIGNER_COUNT_OPTIONS
	const countOptions =
		slots.length > EXPECTED_SESSION_SIGNER_COUNT_MAX &&
		!baseCountOptions.includes(slots.length)
			? [...baseCountOptions, slots.length]
			: baseCountOptions
	const roleOptions = isPreSigned ? PRE_SIGNED_ROLE_OPTIONS : LIVE_ROLE_OPTIONS
	const signerOptionLabel = isPreSigned ? preSignedSignerOptionLabel : liveSignerOptionLabel
	const isRenMeeting = sessionMode !== undefined && sessionUsesVideoMeeting(sessionMode)
	const isIenMeeting = sessionMode === "in_person"
	const hasNonEnpSigners = nonEnpSessionSignerSlots(slots).length > 0
	/** ENP always signs last — hide their schedule picker when other signers exist (REN + IEN). */
	const hideEnpSchedule = (isRenMeeting || isIenMeeting) && hasNonEnpSigners
	/** Queued REN: show the earliest client or witness first and the ENP last. Stored slots stay put. */
	const queueBySchedule = isRenMeeting && !sharedSchedule && hasNonEnpSigners
	const rowIndexes = queueBySchedule
		? queuedSigningOrderIndexes(slots)
		: slots.map((_, index) => index)
	const firstSignerIndex = queueBySchedule
		? rowIndexes.find(index => slots[index]?.role !== "enp")
		: undefined
	const scheduleCompareSlots = hideEnpSchedule ? nonEnpSessionSignerSlots(slots) : slots
	const schedulesShared = areSignerSchedulesShared(sharedSchedule ? slots : scheduleCompareSlots)
	const scheduleMin = minDatetimeLocalValue()
	const meetingTime = sharedMeetingTime(slots, fallbackScheduledAt)

	const emitSlots = (next: SessionSignerSlot[]) => {
		onChange(
			(isRenMeeting || isIenMeeting) && nonEnpSessionSignerSlots(next).length > 0
				? syncEnpScheduledAtFromNonEnpSigners(next)
				: next
		)
	}

	const scheduleKey = slots.map(slot => `${slot.role}:${slot.scheduledAt}`).join("|")

	// Shared room is one meeting. Collapse leftover per-signer times onto the earliest one.
	React.useEffect(() => {
		if (!sharedSchedule || disabled || HIDE_SCHEDULE_TIMES || slots.length === 0) return
		if (areSignerSchedulesShared(slots)) return
		const sharedAt = sharedMeetingTime(slots, fallbackScheduledAt)
		emitSlots(slots.map(slot => ({ ...slot, scheduledAt: sharedAt })))
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only when the shared flag or times change
	}, [sharedSchedule, disabled, scheduleKey])

	return (
		<div className="space-y-3">
			{!addSignerButtons && (
				<div className="space-y-2">
					<Label htmlFor={`${id}-count`}>
						{isPreSigned
							? "How many people will sign during this session?"
							: "How many people will sign this document, including you and the principal?"}
					</Label>
					<Select
						value={String(slots.length)}
						disabled={disabled}
						onValueChange={next => {
							if (!next) return
							emitSlots(
								resizeSlotsForMode(
									slots,
									Number.parseInt(next, 10),
									signingMode,
									fallbackScheduledAt
								)
							)
						}}
					>
						<SelectTrigger id={`${id}-count`} className="w-full max-w-xs">
							<SelectValue>{signerOptionLabel(slots.length)}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{countOptions.map(count => (
								<SelectItem key={count} value={String(count)}>
									{signerOptionLabel(count)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					{isPreSigned && !hideHelpers ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{
								"The client's signature is already on the document. Assign ENP and any witnesses who still need to sign during the session."
							}
						</p>
					) : null}
				</div>
			)}

			<div className="space-y-2">
				<div className="flex items-start justify-between gap-3">
					<p className="text-sm font-medium">
						{HIDE_SCHEDULE_TIMES ? "Signer roles" : "Assign Signer Roles and Select Schedule"}
					</p>
					{addSignerButtons && (
						<Button
							type="button"
							variant="outline"
							className="h-9 shrink-0"
							disabled={disabled}
							onClick={() =>
								emitSlots(
									resizeSlotsForMode(
										slots,
										slots.length + 1,
										signingMode,
										sharedSchedule ? meetingTime : fallbackScheduledAt
									)
								)
							}
						>
							Add signer
						</Button>
					)}
				</div>
				{hideHelpers || HIDE_SCHEDULE_TIMES || sharedSchedule ? null : (
					<p className="text-muted-foreground text-xs leading-relaxed">
						{queueBySchedule
							? "Each signer joins at their own time. The earliest schedule signs first. You sign last, after the last client or witness."
							: hideEnpSchedule
								? isRenMeeting
									? "One REN meeting and one document. Each signer can only join at their own time; you sign last after everyone else — set schedules for other signers only."
									: "Same time = one session. Different times = separate signing windows. You always sign last — set schedules for clients and witnesses only."
								: "Same time = one session. Different times = separate signing windows (IEN), or one REN meeting where each signer joins at their own time."}
						{schedulesShared ? null : " Different schedules detected."}
					</p>
				)}
				<ul className="space-y-2">
					{rowIndexes.map(index => {
						const slot = slots[index]!
						const isEnpRow = index === 0 || slot.role === "enp"
						const signerName = signerNames?.[index]?.trim() || null
						const showSchedule =
							!HIDE_SCHEDULE_TIMES && !sharedSchedule && !(hideEnpSchedule && isEnpRow)
						return (
							<li
								key={`${id}-signer-${index}`}
								className={
									showSchedule
										? "grid gap-2 rounded-lg border p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_minmax(0,200px)] sm:items-end"
										: "grid gap-2 rounded-lg border p-2.5 sm:items-end"
								}
							>
								<div className="space-y-1.5">
									<div className="flex items-center justify-between gap-2">
										<Label
											htmlFor={`${id}-role-${index}`}
											className="text-muted-foreground text-xs"
										>
											{signerName ? `Signer ${index + 1} — ${signerName}` : `Signer ${index + 1}`}
										</Label>
										{addSignerButtons && index >= minCount && index === slots.length - 1 && (
											<Button
												type="button"
												variant="ghost"
												size="icon-sm"
												aria-label={`Remove signer ${index + 1}`}
												className="text-destructive"
												disabled={disabled}
												onClick={() =>
													emitSlots(slots.filter((_, slotIndex) => slotIndex !== index))
												}
											>
												×
											</Button>
										)}
									</div>
									<Select
										value={index === 0 ? "enp" : slot.role}
										disabled={disabled || index === 0}
										onValueChange={next =>
											emitSlots(
												slots.map((current, roleIndex) =>
													roleIndex === index
														? {
																...current,
																role: (index === 0 ? "enp" : next) as SessionSignerRole,
															}
														: roleIndex === 0
															? { ...current, role: "enp" }
															: current
												)
											)
										}
									>
										<SelectTrigger id={`${id}-role-${index}`} className="w-full">
											<SelectValue>
												{roleLabel(index === 0 ? "enp" : slot.role, signingMode)}
											</SelectValue>
										</SelectTrigger>
										<SelectContent>
											{roleOptions.map(option => (
												<SelectItem key={option.value} value={option.value}>
													{option.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									{!hideHelpers &&
									!HIDE_SCHEDULE_TIMES &&
									queueBySchedule &&
									index === firstSignerIndex ? (
										<p className="text-muted-foreground text-xs leading-relaxed">
											Signs first — earliest schedule.
										</p>
									) : null}
									{!hideHelpers &&
									!HIDE_SCHEDULE_TIMES &&
									!sharedSchedule &&
									hideEnpSchedule &&
									isEnpRow ? (
										<p className="text-muted-foreground text-xs leading-relaxed">
											{queueBySchedule
												? "Signs last — schedule follows the last client or witness."
												: "Signs last — schedule follows the other signers."}
										</p>
									) : null}
								</div>
								{showSchedule ? (
									<div className="space-y-1.5 sm:col-span-2">
										<Label
											htmlFor={`${id}-schedule-${index}`}
											className={hideHelpers ? "sr-only" : "text-muted-foreground text-xs"}
										>
											{hideHelpers
												? "Schedule"
												: "Please schedule the appointment in advance of the current time slot."}
										</Label>
										<DateTimeLocalPicker
											id={`${id}-schedule-${index}`}
											dateLabel={null}
											timeLabel={null}
											ariaLabel="Schedule"
											disabled={disabled}
											min={scheduleMin}
											value={toDatetimeLocalValue(slot.scheduledAt)}
											onChange={nextValue => {
												emitSlots(
													slots.map((current, roleIndex) =>
														roleIndex === index
															? {
																	...current,
																	scheduledAt: nextValue
																		? clampScheduleToNotPast(fromDatetimeLocalValue(nextValue))
																		: "",
																}
															: current
													)
												)
											}}
										/>
										{showTakenSchedules ? (
											<TakenSchedulesForDay
												scheduledAt={slot.scheduledAt}
												sessionMode={sessionMode}
												excludeReviewId={excludeReviewId}
											/>
										) : null}
									</div>
								) : null}
							</li>
						)
					})}
				</ul>
				{sharedSchedule && !HIDE_SCHEDULE_TIMES ? (
					<div className="max-w-md space-y-1.5">
						<Label
							htmlFor={`${id}-schedule`}
							className={hideHelpers ? "sr-only" : "text-muted-foreground text-xs"}
						>
							{hideHelpers
								? "Schedule"
								: "Please schedule the appointment in advance of the current time slot."}
						</Label>
						<DateTimeLocalPicker
							id={`${id}-schedule`}
							dateLabel={null}
							timeLabel={null}
							ariaLabel="Schedule"
							disabled={disabled}
							min={scheduleMin}
							value={toDatetimeLocalValue(meetingTime)}
							onChange={nextValue => {
								const scheduledAt = nextValue
									? clampScheduleToNotPast(fromDatetimeLocalValue(nextValue))
									: ""
								emitSlots(slots.map(slot => ({ ...slot, scheduledAt })))
							}}
						/>
						{showTakenSchedules ? (
							<TakenSchedulesForDay
								scheduledAt={meetingTime}
								sessionMode={sessionMode}
								excludeReviewId={excludeReviewId}
							/>
						) : null}
					</div>
				) : null}
			</div>
			{validationMessage ? (
				<p className="text-destructive text-xs leading-relaxed">{validationMessage}</p>
			) : null}
		</div>
	)
}

export {
	migrateSessionSignerSlotsToSigningMode,
	rolesFromSessionSignerSlots,
	validateSessionSignerSlots,
}
