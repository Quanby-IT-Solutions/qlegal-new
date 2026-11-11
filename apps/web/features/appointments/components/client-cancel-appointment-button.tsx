"use client"

import { useState } from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { surfaceText } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"

import {
	useCancelAppointmentMutation,
	useClientCancelPreviewQuery,
} from "../api/appointments.hooks"
import { canClientCancelAppointment } from "../lib/can-client-cancel-appointment"
import { canCancelRenInSessionAppointment } from "../lib/ren-in-session-cancel"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

export function ClientCancelAppointmentButton({
	appointment,
	appearance = "default",
	onCancelled,
	open: openProp,
	onOpenChange,
}: {
	appointment: Appointment
	onCancelled?: () => void
	/** Compact red action used in the client transactions table. */
	appearance?: "default" | "row"
	/** Controlled open — when set with onOpenChange, the trigger button is hidden. */
	open?: boolean
	onOpenChange?: (open: boolean) => void
}) {
	const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
	const controlled = openProp !== undefined && onOpenChange !== undefined
	const open = controlled ? openProp : uncontrolledOpen
	const setOpen = controlled ? onOpenChange : setUncontrolledOpen
	const cancel = useCancelAppointmentMutation()
	const previewQuery = useClientCancelPreviewQuery(appointment.id, open)

	if (!canClientCancelAppointment(appointment.status, appointment.sessionMode)) return null

	const preview = previewQuery.data
	const inSessionRen = canCancelRenInSessionAppointment(appointment)

	async function handleConfirm(payload: { reason: string; reasonCode: string }) {
		try {
			await cancel.mutateAsync({
				id: appointment.id,
				reason: payload.reason,
				reasonCode: payload.reasonCode,
			})
			toast.success(inSessionRen ? "Session cancelled" : "Appointment cancelled")
			setOpen(false)
			onCancelled?.()
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not cancel appointment"))
		}
	}

	return (
		<>
			{controlled ? null : (
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={() => setOpen(true)}
					disabled={cancel.isPending}
					className={cn(
						appearance === "row" && surfaceText.crimson,
						"bg-card h-9 shrink-0 gap-1.5 rounded-lg whitespace-nowrap hover:bg-[color-mix(in_srgb,var(--brand-red,#d71920)_10%,transparent)]"
					)}
				>
					{appearance === "row" ? (
						<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden />
					) : null}
					{inSessionRen ? "Cancel session" : "Cancel"}
				</Button>
			)}
			<CancelAppointmentDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={appointment.title}
				actor="client"
				inSessionRen={inSessionRen}
				beforePayment={appointment.status === "pending" || appointment.status === "quote_sent"}
				isPending={cancel.isPending || previewQuery.isLoading}
				isFirstFreeCancellation={preview?.isFirstFreeCancellation ?? true}
				cancellationFeePhp={preview?.cancellationFeePhp ?? 0}
				creditToTokenPhp={preview?.creditToTokenPhp ?? 0}
				creditToTokenTokens={preview?.creditToTokenTokens ?? 0}
				deferFeeToNextQuotePhp={preview?.deferFeeToNextQuotePhp ?? 0}
				onConfirm={handleConfirm}
			/>
		</>
	)
}
