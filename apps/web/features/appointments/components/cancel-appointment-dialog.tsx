"use client"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"

interface CancelAppointmentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentTitle?: string
	onConfirm: () => void
	isPending?: boolean
}

export function CancelAppointmentDialog({
	open,
	onOpenChange,
	appointmentTitle,
	onConfirm,
	isPending = false,
}: CancelAppointmentDialogProps) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Cancel appointment?</AlertDialogTitle>
					<AlertDialogDescription>
						{appointmentTitle ? (
							<>
								You are about to cancel <strong>{appointmentTitle}</strong>.
							</>
						) : (
							"You are about to cancel this appointment."
						)}{" "}
						If you already paid online, a refund request will be submitted for admin approval. You
						can track its status on your Appointments page. This cannot be undone.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>Keep appointment</AlertDialogCancel>
					<AlertDialogAction disabled={isPending} onClick={onConfirm}>
						{isPending ? "Cancelling…" : "Cancel appointment"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
