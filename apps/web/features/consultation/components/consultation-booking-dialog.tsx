"use client"

import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Calendar03Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { CONSULTATION_RATE_PHP_PER_STEP } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { writeEnpClientInviteTarget } from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { formatPhpRate } from "@/features/notary-directory/lib/find-notary-sample"

import { consultationAuthHref, consultationBookingHref } from "../lib/consultation-booking"
import type { ConsultationSlotSelection } from "./consultation-schedule-grid"

export interface ConsultationBookingSelection extends ConsultationSlotSelection {
	enpId: string
	enpDisplayName: string
}

interface ConsultationBookingDialogProps {
	selection: ConsultationBookingSelection | null
	isLoggedIn: boolean
	onOpenChange: (open: boolean) => void
}

export function ConsultationBookingDialog({
	selection,
	isLoggedIn,
	onOpenChange,
}: ConsultationBookingDialogProps) {
	const router = useRouter()

	function continueTo(kind: "booking" | "login" | "register") {
		if (!selection) return
		writeEnpClientInviteTarget({
			enpId: selection.enpId,
			enpDisplayName: selection.enpDisplayName,
		})
		const bookingHref = consultationBookingHref({
			enpId: selection.enpId,
			enpDisplayName: selection.enpDisplayName,
			scheduledAtIso: selection.scheduledAtIso,
			durationMinutes: selection.durationMinutes,
		})
		const href = kind === "booking" ? bookingHref : consultationAuthHref(kind, bookingHref)
		router.push(href as Route)
	}

	return (
		<Dialog open={selection !== null} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				{selection ? (
					<>
						<DialogHeader>
							<DialogTitle>Book a consultation</DialogTitle>
							<DialogDescription>
								Remote consultation with{" "}
								<span className="text-foreground font-medium">{selection.enpDisplayName}</span>
							</DialogDescription>
						</DialogHeader>

						<div className="bg-muted/40 space-y-2 rounded-lg border p-4 text-sm">
							<p className="flex items-center gap-2">
								<HugeiconsIcon
									icon={Calendar03Icon}
									strokeWidth={1.75}
									className="text-primary size-4"
									aria-hidden
								/>
								{selection.dateLabel}
							</p>
							<p className="flex items-center gap-2">
								<HugeiconsIcon
									icon={Clock01Icon}
									strokeWidth={1.75}
									className="text-primary size-4"
									aria-hidden
								/>
								{selection.timeLabel} · {selection.durationMinutes} minutes · held until{" "}
								{selection.holdUntilLabel}
							</p>
							<p className="text-muted-foreground text-xs">
								{formatPhpRate(CONSULTATION_RATE_PHP_PER_STEP)} per 30 minutes. You can attach
								documents for the lawyer on the next step.
							</p>
						</div>

						{isLoggedIn ? (
							<DialogFooter>
								<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
									Cancel
								</Button>
								<Button type="button" onClick={() => continueTo("booking")}>
									Continue booking
								</Button>
							</DialogFooter>
						) : (
							<div className="space-y-3">
								<p className="text-muted-foreground text-center text-xs">
									Create a free account or log in to confirm this schedule. We&apos;ll bring you
									right back to finish booking with this lawyer.
								</p>
								<div className="flex flex-col gap-2 sm:flex-row">
									<Button
										type="button"
										className="flex-1"
										onClick={() => continueTo("register")}
									>
										Sign up to book
									</Button>
									<Button
										type="button"
										variant="outline"
										className="flex-1"
										onClick={() => continueTo("login")}
									>
										Log in
									</Button>
								</div>
							</div>
						)}
					</>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
