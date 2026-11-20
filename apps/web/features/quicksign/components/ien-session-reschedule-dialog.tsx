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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { useRescheduleIenSignerSlotsMutation } from "@/features/appointments/api/appointments.hooks"

function toLocalDateTime(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return ""
	const pad = (value: number) => String(value).padStart(2, "0")
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalDateTime(value: string): string {
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

function slotLabel(slots: SessionSignerSlot[], index: number): string {
	const role = slots[index]?.role
	if (!role) return `Signer ${index + 1}`
	const priorCount = slots.slice(0, index).filter(slot => slot.role === role).length
	if (role === "enp") return priorCount === 0 ? "ENP" : `Additional ENP ${priorCount}`
	if (role === "principal") return priorCount === 0 ? "Client" : `Additional client ${priorCount}`
	return `Witness ${priorCount + 1}`
}

function slotsEqual(a: SessionSignerSlot[], b: SessionSignerSlot[]): boolean {
	return (
		a.length === b.length &&
		a.every(
			(slot, index) =>
				slot.role === b[index]?.role &&
				new Date(slot.scheduledAt).getTime() === new Date(b[index]!.scheduledAt).getTime()
		)
	)
}

export function IenSessionRescheduleDialog({
	appointment,
	open,
	onOpenChange,
}: {
	appointment: Appointment
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const slots = appointment.sessionSignerSlots ?? []
	const signedSlots = appointment.sessionSignerSlotSigned ?? []
	const hasNonEnpSigners = nonEnpSessionSignerSlots(slots).length > 0
	const [draftSlots, setDraftSlots] = React.useState<SessionSignerSlot[]>(slots)
	const [dirty, setDirty] = React.useState(false)
	const reschedule = useRescheduleIenSignerSlotsMutation()

	React.useEffect(() => {
		if (dirty) return
		setDraftSlots(slots)
	}, [dirty, slots])

	React.useEffect(() => {
		if (open) return
		setDraftSlots(slots)
		setDirty(false)
	}, [open, slots])

	function keepSignedSlotsLocked(next: SessionSignerSlot[]): SessionSignerSlot[] {
		return next.map((slot, index) => {
			if (!signedSlots[index]) return slot
			const saved = slots[index]
			return saved ? { ...slot, scheduledAt: saved.scheduledAt } : slot
		})
	}

	function updateSchedule(index: number, value: string) {
		if (signedSlots[index]) return
		const updated = draftSlots.map((slot, slotIndex) =>
			slotIndex === index ? { ...slot, scheduledAt: fromLocalDateTime(value) } : slot
		)
		const synced = hasNonEnpSigners ? syncEnpScheduledAtFromNonEnpSigners(updated) : updated
		setDraftSlots(keepSignedSlotsLocked(synced))
		setDirty(true)
	}

	async function saveSchedules() {
		if (!dirty || !draftSlots.length) return
		const normalized = keepSignedSlotsLocked(
			hasNonEnpSigners ? syncEnpScheduledAtFromNonEnpSigners(draftSlots) : draftSlots
		).map(slot => ({ ...slot, scheduledAt: slot.scheduledAt.trim() }))
		if (
			normalized.some(
				slot => !slot.role || !slot.scheduledAt || Number.isNaN(Date.parse(slot.scheduledAt))
			)
		) {
			toast.error("Each signer needs a valid schedule before updating.")
			return
		}
		if (slotsEqual(normalized, slots)) {
			setDraftSlots(slots)
			setDirty(false)
			return
		}
		try {
			await reschedule.mutateAsync({ id: appointment.id, sessionSignerSlots: normalized })
			setDraftSlots(normalized)
			setDirty(false)
			toast.success("Signer schedules updated. Affected signers were notified in Messages.")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not update signer schedules."))
		}
	}

	if (HIDE_SCHEDULE_TIMES || slots.length === 0) return null

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[min(90dvh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-xl">
				<DialogHeader className="pr-8">
					<DialogTitle>Reschedule IEN signers</DialogTitle>
					<DialogDescription>
						Adjust pending signer times for {appointment.title || "this session"}. Signed slots stay
						locked.
					</DialogDescription>
				</DialogHeader>
				{hasNonEnpSigners ? (
					<p className="text-muted-foreground text-xs">
						The ENP signs last, so the ENP schedule follows the latest client or witness time.
					</p>
				) : null}
				<div className="space-y-3">
					{draftSlots.map((slot, index) => {
						const label = slotLabel(draftSlots, index)
						const followsOthers = hasNonEnpSigners && slot.role === "enp"
						const signed = Boolean(signedSlots[index])
						return (
							<div
								key={`${slot.role}-${index}`}
								className="grid min-w-0 gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-end"
							>
								<div className="space-y-1">
									<p className="text-sm font-medium">{label}</p>
									{signed ? (
										<p className="text-muted-foreground text-xs">Signed — schedule locked</p>
									) : followsOthers ? (
										<p className="text-muted-foreground text-xs">
											Schedule follows the other signers
										</p>
									) : null}
								</div>
								<div className="min-w-0 space-y-1">
									<Label htmlFor={`ien-reschedule-${appointment.id}-${index}`} className="text-xs">
										Schedule
									</Label>
									<DateTimeLocalPicker
										id={`ien-reschedule-${appointment.id}-${index}`}
										dateLabel={null}
										timeLabel={null}
										ariaLabel={`${label} schedule`}
										size="sm"
										allowAnyDateRange
										disabled={signed || followsOthers || reschedule.isPending}
										value={toLocalDateTime(slot.scheduledAt)}
										onChange={value => updateSchedule(index, value)}
									/>
								</div>
							</div>
						)
					})}
				</div>
				<div className="flex flex-wrap justify-end gap-2 border-t pt-3">
					<Button
						type="button"
						variant="outline"
						disabled={reschedule.isPending}
						onClick={() => {
							setDraftSlots(slots)
							setDirty(false)
							onOpenChange(false)
						}}
					>
						Cancel
					</Button>
					<Button
						type="button"
						disabled={!dirty || reschedule.isPending}
						onClick={() => void saveSchedules()}
					>
						{reschedule.isPending ? <Spinner className="mr-2" /> : null}
						Update schedules
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
