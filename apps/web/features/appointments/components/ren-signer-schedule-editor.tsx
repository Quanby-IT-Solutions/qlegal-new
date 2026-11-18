"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	nonEnpSessionSignerSlots,
	syncEnpScheduledAtFromNonEnpSigners,
	type Appointment,
	type SessionSignerSlot,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { DateTimeLocalPicker } from "@/core/components/ui/date-time-picker"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { useRescheduleRenSignerSlotsMutation } from "@/features/appointments/api/appointments.hooks"
import {
	clampScheduleToNotPast,
	fromDatetimeLocalValue,
	minDatetimeLocalValue,
	toDatetimeLocalValue,
} from "@/features/appointments/components/session-signer-roles-field"
import {
	formatSignerScheduleLabel,
	labelNonEnpSignerSlots,
	roleLabelForSignerSchedule,
	splitRenSignerMeetings,
} from "@/features/document-review/lib/ren-signer-meeting-schedules"

function slotsEqual(a: SessionSignerSlot[], b: SessionSignerSlot[]): boolean {
	if (a.length !== b.length) return false
	return a.every(
		(slot, index) =>
			slot.role === b[index]?.role &&
			new Date(slot.scheduledAt).getTime() === new Date(b[index]!.scheduledAt).getTime()
	)
}

/** Full sessionSignerSlots index for the Nth non-ENP signer (0-based). */
function fullSlotIndexForNonEnp(slots: SessionSignerSlot[], nonEnpIndex: number): number | null {
	let seen = -1
	for (let i = 0; i < slots.length; i++) {
		if (slots[i]!.role === "enp") continue
		seen += 1
		if (seen === nonEnpIndex) return i
	}
	return null
}

function withSignedSlotsLocked(
	next: SessionSignerSlot[],
	original: SessionSignerSlot[],
	signedByIndex: boolean[]
): SessionSignerSlot[] {
	return next.map((slot, index) => {
		if (!signedByIndex[index]) return slot
		const locked = original[index]
		return locked ? { ...slot, scheduledAt: locked.scheduledAt } : slot
	})
}

export function RenSignerScheduleEditor({
	appointment,
	canEdit,
	showLiveFeeNotice = true,
	className,
}: {
	appointment: Appointment
	canEdit: boolean
	/** When false, parent (e.g. reschedule dialog) owns the live-fee copy. */
	showLiveFeeNotice?: boolean
	className?: string
}) {
	const slots = appointment.sessionSignerSlots ?? []
	const signedByIndex = appointment.sessionSignerSlotSigned ?? []
	const childAppointmentIds = appointment.childAppointmentIds ?? []
	const hasSplitChildren = childAppointmentIds.length > 0
	const [draftSlots, setDraftSlots] = React.useState<SessionSignerSlot[]>(slots)
	const [dirty, setDirty] = React.useState(false)
	const reschedule = useRescheduleRenSignerSlotsMutation()

	React.useEffect(() => {
		if (dirty) return
		setDraftSlots(slots)
	}, [dirty, slots])

	const displaySlots = dirty ? draftSlots : slots
	const splitMeetings = hasSplitChildren
		? splitRenSignerMeetings({
				slots: displaySlots,
				childAppointmentIds,
			})
		: []
	const nonEnpDraft = nonEnpSessionSignerSlots(displaySlots)
	const signerRows = labelNonEnpSignerSlots(displaySlots)
	/** One meeting, several signers: each joins at their own slot, so edit each time separately. */
	const perSignerSchedules = !hasSplitChildren && signerRows.length > 1
	const scheduleMin = minDatetimeLocalValue()
	const anyNonEnpSigned = nonEnpDraft.some((_, nonEnpIndex) => {
		const fullIndex = fullSlotIndexForNonEnp(displaySlots, nonEnpIndex)
		return fullIndex !== null && Boolean(signedByIndex[fullIndex])
	})

	const isNonEnpSigned = (nonEnpIndex: number): boolean => {
		const fullIndex = fullSlotIndexForNonEnp(displaySlots, nonEnpIndex)
		return fullIndex !== null && Boolean(signedByIndex[fullIndex])
	}

	const updateNonEnpAt = (nonEnpIndex: number, scheduledAt: string) => {
		if (isNonEnpSigned(nonEnpIndex)) return
		const next = displaySlots.map(slot => ({ ...slot }))
		let seen = -1
		for (let i = 0; i < next.length; i++) {
			if (next[i]!.role === "enp") continue
			seen += 1
			if (seen === nonEnpIndex) {
				next[i] = { ...next[i]!, scheduledAt }
				break
			}
		}
		setDraftSlots(
			syncEnpScheduledAtFromNonEnpSigners(withSignedSlotsLocked(next, slots, signedByIndex))
		)
		setDirty(true)
	}

	const updateSharedSchedule = (scheduledAt: string) => {
		if (anyNonEnpSigned) return
		setDraftSlots(
			syncEnpScheduledAtFromNonEnpSigners(displaySlots.map(slot => ({ ...slot, scheduledAt })))
		)
		setDirty(true)
	}

	async function handleSave() {
		if (!dirty || !displaySlots.length) return
		const sessionSignerSlots = syncEnpScheduledAtFromNonEnpSigners(
			withSignedSlotsLocked(
				displaySlots.map(slot => ({
					...slot,
					scheduledAt: clampScheduleToNotPast(slot.scheduledAt.trim()),
				})),
				slots,
				signedByIndex
			)
		)
		if (sessionSignerSlots.some(slot => !slot.scheduledAt || !slot.role)) {
			toast.error("Each signer needs a valid schedule before updating.")
			return
		}
		if (slotsEqual(sessionSignerSlots, slots)) {
			setDraftSlots(slots)
			setDirty(false)
			return
		}
		try {
			const closesLiveMeeting = appointment.status === "in_session" && hasSplitChildren
			await reschedule.mutateAsync({
				id: appointment.id,
				sessionSignerSlots,
			})
			setDraftSlots(sessionSignerSlots)
			setDirty(false)
			toast.success(
				closesLiveMeeting
					? "Schedules updated. The live meeting was closed and 1 Qredit was charged."
					: "Signer schedules updated. Invited signers were emailed their new time and link."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update signer schedules."))
		}
	}

	function handleReset() {
		setDraftSlots(slots)
		setDirty(false)
	}

	if (HIDE_SCHEDULE_TIMES) return null

	if (!slots.length && !hasSplitChildren) {
		return (
			<div className={cn("min-w-0 space-y-1 sm:col-span-2", className)}>
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					Schedule
				</p>
				<p className="text-sm font-medium">{formatSignerScheduleLabel(appointment.scheduledAt)}</p>
			</div>
		)
	}

	if (!canEdit) {
		if (hasSplitChildren) {
			return (
				<div className={cn("min-w-0 space-y-2 sm:col-span-2", className)}>
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Signer schedules
					</p>
					<ul className="space-y-1.5">
						{splitMeetings.map(meeting => (
							<li key={meeting.childAppointmentId} className="text-sm">
								<span className="font-medium">{roleLabelForSignerSchedule(meeting.role)}</span>
								<span className="text-muted-foreground">
									{" "}
									·{" "}
									{meeting.scheduledAt
										? formatSignerScheduleLabel(meeting.scheduledAt)
										: "Schedule pending"}
								</span>
							</li>
						))}
					</ul>
					<p className="text-muted-foreground text-xs leading-relaxed">
						You sign last in each signer meeting.
					</p>
				</div>
			)
		}
		if (perSignerSchedules) {
			return (
				<div className={cn("min-w-0 space-y-2 sm:col-span-2", className)}>
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Signer schedules
					</p>
					<ul className="space-y-1.5">
						{signerRows.map((row, index) => (
							<li key={`${row.label}-${index}`} className="text-sm">
								<span className="font-medium">{row.label}</span>
								<span className="text-muted-foreground">
									{" "}
									· {formatSignerScheduleLabel(row.scheduledAt)}
								</span>
							</li>
						))}
					</ul>
					<p className="text-muted-foreground text-xs leading-relaxed">
						One meeting and one document. Each signer joins at their own time; the notary signs
						last.
					</p>
				</div>
			)
		}
		return (
			<div className={cn("min-w-0 space-y-1 sm:col-span-2", className)}>
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					Schedule
				</p>
				<p className="text-sm font-medium">{formatSignerScheduleLabel(appointment.scheduledAt)}</p>
			</div>
		)
	}

	return (
		<div
			className={cn("w-full max-w-full min-w-0 space-y-3 sm:col-span-2", className)}
			data-testid="ren-signer-schedule-editor"
		>
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
				{hasSplitChildren || perSignerSchedules ? "Signer schedules" : "Schedule"}
			</p>
			{showLiveFeeNotice && appointment.status === "in_session" ? (
				<p
					className="min-w-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed break-words text-amber-950 dark:text-amber-100"
					data-testid="ren-schedule-live-fee-notice"
				>
					Updating schedules while in session ends the live meeting, returns this appointment to
					confirmed, charges 1 Qredit, transfers remaining meeting time to the next Start meeting, and
					Start meeting is available again only at the new signer schedule.
				</p>
			) : null}
			{hasSplitChildren ? (
				<ul className="min-w-0 space-y-2">
					{splitMeetings.map((meeting, index) => {
						const slot = nonEnpDraft[index]
						const signed = isNonEnpSigned(index)
						return (
							<li
								key={meeting.childAppointmentId}
								className="grid min-w-0 gap-2 rounded-lg border p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-end"
							>
								<div className="min-w-0 space-y-1">
									<p className="text-sm font-medium break-words">{meeting.label}</p>
									<p className="text-muted-foreground text-xs">
										{roleLabelForSignerSchedule(meeting.role)} meeting
									</p>
									{signed ? (
										<p className="text-muted-foreground text-xs">Signed — schedule locked</p>
									) : null}
								</div>
								<div className="min-w-0 space-y-1.5">
									<Label
										htmlFor={`ren-schedule-${meeting.childAppointmentId}`}
										className="text-muted-foreground text-xs"
									>
										Schedule
									</Label>
									<DateTimeLocalPicker
										id={`ren-schedule-${meeting.childAppointmentId}`}
										dateLabel={null}
										timeLabel={null}
										ariaLabel="Schedule"
										size="sm"
										min={scheduleMin}
										disabled={signed}
										value={toDatetimeLocalValue(slot?.scheduledAt ?? meeting.scheduledAt)}
										onChange={nextValue => {
											updateNonEnpAt(
												index,
												nextValue
													? clampScheduleToNotPast(fromDatetimeLocalValue(nextValue))
													: (slot?.scheduledAt ?? meeting.scheduledAt)
											)
										}}
									/>
								</div>
							</li>
						)
					})}
				</ul>
			) : perSignerSchedules ? (
				<ul className="min-w-0 space-y-2">
					{signerRows.map((row, index) => {
						const signed = isNonEnpSigned(index)
						return (
							<li
								key={`${row.label}-${index}`}
								className="grid min-w-0 gap-2 rounded-lg border p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-end"
							>
								<div className="min-w-0 space-y-1">
									<p className="text-sm font-medium break-words">{row.label}</p>
									<p className="text-muted-foreground text-xs">
										{roleLabelForSignerSchedule(row.role)} signing time
									</p>
									{signed ? (
										<p className="text-muted-foreground text-xs">Signed — schedule locked</p>
									) : null}
								</div>
								<div className="min-w-0 space-y-1.5">
									<Label
										htmlFor={`ren-signer-schedule-${index}`}
										className="text-muted-foreground text-xs"
									>
										Schedule
									</Label>
									<DateTimeLocalPicker
										id={`ren-signer-schedule-${index}`}
										dateLabel={null}
										timeLabel={null}
										ariaLabel={`${row.label} schedule`}
										size="sm"
										min={scheduleMin}
										disabled={signed}
										value={toDatetimeLocalValue(row.scheduledAt)}
										onChange={nextValue => {
											updateNonEnpAt(
												index,
												nextValue
													? clampScheduleToNotPast(fromDatetimeLocalValue(nextValue))
													: row.scheduledAt
											)
										}}
									/>
								</div>
							</li>
						)
					})}
				</ul>
			) : (
				<div className="min-w-0 space-y-1.5">
					<Label htmlFor="ren-shared-schedule" className="text-muted-foreground text-xs">
						Meeting time
					</Label>
					<DateTimeLocalPicker
						id="ren-shared-schedule"
						dateLabel={null}
						timeLabel={null}
						ariaLabel="Meeting time"
						min={scheduleMin}
						disabled={anyNonEnpSigned}
						value={toDatetimeLocalValue(displaySlots[0]?.scheduledAt ?? appointment.scheduledAt)}
						onChange={nextValue => {
							updateSharedSchedule(
								nextValue
									? clampScheduleToNotPast(fromDatetimeLocalValue(nextValue))
									: appointment.scheduledAt
							)
						}}
					/>
					{anyNonEnpSigned ? (
						<p className="text-muted-foreground text-xs">Signed — schedule locked</p>
					) : null}
				</div>
			)}
			{hasSplitChildren ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					You sign last in each signer meeting. Matching times share one Start meeting; different
					times keep separate Start actions. Each schedule stays editable on its own.
				</p>
			) : perSignerSchedules ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					One meeting and one document. Each signer can join only from their own time; after you
					save, unsigned signing order follows earlier schedules (people who already signed stay
					fixed). You sign last after everyone else.
				</p>
			) : null}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					type="button"
					size="sm"
					disabled={!dirty || reschedule.isPending || slotsEqual(displaySlots, slots)}
					onClick={() => void handleSave()}
				>
					{reschedule.isPending ? <Spinner className="mr-2" /> : null}
					{displaySlots.length > 1 ? "Update schedules" : "Update schedule"}
				</Button>
				{dirty ? (
					<Button
						type="button"
						size="sm"
						variant="ghost"
						disabled={reschedule.isPending}
						onClick={handleReset}
					>
						Reset
					</Button>
				) : null}
			</div>
		</div>
	)
}
