"use client"

import * as React from "react"

import { ENP_FULL_CANCELLATION_POLICY } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"

import {
	CLIENT_CANCEL_REASON_OTHER,
	ENP_CANCEL_REASON_OPTIONS,
	ENP_DECLINE_REASON_OPTIONS,
	normalizeAppointmentCancelReasonCode,
	resolveAppointmentCancelReason,
} from "../lib/appointment-cancel-reasons"
import type { CancelReasonPayload } from "./cancel-appointment-dialog"

interface DeclineDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** Shown so ENPs can tell apart same-day / same-title bookings. */
	appointmentTitle?: string
	onConfirm: (payload: CancelReasonPayload) => void
	/** When true, copy reflects ENP cancellation (refund may apply). */
	cancelMode?: boolean
	/**
	 * Cancelling an IEN signing session that has no booking/fee yet: no appointment or
	 * payment-credit wording applies.
	 */
	sessionOnly?: boolean
	/** Offered before the 1 Qredit debit when this cancel is a real booking. */
	onReschedule?: () => void
}

export function DeclineDialog({
	open,
	onOpenChange,
	appointmentTitle,
	onConfirm,
	cancelMode = false,
	sessionOnly = false,
	onReschedule,
}: DeclineDialogProps) {
	const subject = sessionOnly ? "IEN session" : "appointment"
	const [selectedReason, setSelectedReason] = React.useState("")
	const [otherReason, setOtherReason] = React.useState("")
	const options = cancelMode ? ENP_CANCEL_REASON_OPTIONS : ENP_DECLINE_REASON_OPTIONS
	const resolvedReason = resolveAppointmentCancelReason(selectedReason, otherReason, options)
	const showOtherField = selectedReason === CLIENT_CANCEL_REASON_OTHER
	const selectedLabel = options.find(opt => opt.value === selectedReason)?.label ?? null

	function reset() {
		setSelectedReason("")
		setOtherReason("")
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!resolvedReason) return
		onConfirm({
			reason: resolvedReason,
			reasonCode: normalizeAppointmentCancelReasonCode(selectedReason, options),
		})
		reset()
		onOpenChange(false)
	}

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (!next) reset()
				onOpenChange(next)
			}}
			disablePointerDismissal
		>
			<DialogContent className="flex max-h-[calc(100dvh-2rem)] min-w-0 flex-col overflow-hidden sm:max-w-md">
				<form onSubmit={handleSubmit} className="flex min-h-0 min-w-0 flex-1 flex-col">
					<div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
						<DialogHeader>
							<DialogTitle>{cancelMode ? `Cancel ${subject}` : "Decline appointment"}</DialogTitle>
							<DialogDescription className="min-w-0">
								{appointmentTitle ? (
									<>
										You are about to {cancelMode ? "cancel" : "decline"}{" "}
										<strong className="min-w-0 [overflow-wrap:anywhere] break-all">
											{appointmentTitle}
										</strong>
										.{" "}
									</>
								) : null}
								{cancelMode && sessionOnly
									? "Choose a reason for cancelling this IEN session. Signing stops for everyone and the session can no longer be resumed. No booking is attached, so no Qredit is charged."
									: cancelMode
										? `Choose a reason for cancelling this appointment. ${ENP_FULL_CANCELLATION_POLICY}`
										: "Choose a reason for declining this appointment request."}
							</DialogDescription>
						</DialogHeader>
						<div className="min-w-0 space-y-3 py-4">
							<div className="space-y-1.5">
								<Label htmlFor="enp-reason">Reason</Label>
								<Select
									value={selectedReason || null}
									onValueChange={value => setSelectedReason(String(value ?? ""))}
								>
									<SelectTrigger id="enp-reason" className="w-full min-w-0">
										{selectedLabel ? (
											<span className="truncate text-left">{selectedLabel}</span>
										) : (
											<SelectValue>Select a reason</SelectValue>
										)}
									</SelectTrigger>
									<SelectContent>
										{options.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							{showOtherField ? (
								<div className="space-y-1.5">
									<Label htmlFor="enp-reason-other">Tell us more</Label>
									<Textarea
										id="enp-reason-other"
										placeholder="Add a short explanation…"
										value={otherReason}
										onChange={e => setOtherReason(e.target.value)}
										rows={3}
									/>
								</div>
							) : null}
						</div>
					</div>
					<DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
						<Button
							type="button"
							variant="outline"
							className="w-full sm:w-auto"
							onClick={() => onOpenChange(false)}
						>
							Back
						</Button>
						{cancelMode && !sessionOnly && onReschedule ? (
							<Button
								type="button"
								variant="outline"
								className="w-full sm:w-auto"
								onClick={() => {
									onOpenChange(false)
									onReschedule()
								}}
							>
								Reschedule
							</Button>
						) : null}
						<Button
							type="submit"
							variant="destructive"
							className="w-full sm:w-auto"
							disabled={!resolvedReason}
						>
							{cancelMode ? `Cancel ${subject}` : "Decline"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
