"use client"

import { useState } from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Calendar03Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { sanitizePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { ConsultationDisclaimer } from "@/features/consultation/components/consultation-disclaimer"
import { writeEnpClientInviteTarget } from "@/features/enp-client-invite/lib/enp-client-invite-target"

import {
	consultationAuthHref,
	consultationBookingHref,
	type BookingPurpose,
} from "../lib/consultation-booking"
import {
	NOTARIZATION_WITHDRAWN_MESSAGE,
	readNotarizationAvailability,
} from "../lib/notarization-availability"
import type { ConsultationSlotSelection } from "./consultation-schedule-grid"

export interface ConsultationBookingSelection extends ConsultationSlotSelection {
	enpId: string
	enpDisplayName: string
}

interface ConsultationBookingDialogProps {
	selection: ConsultationBookingSelection | null
	isLoggedIn: boolean
	purpose?: BookingPurpose
	/**
	 * Where a guest comes back to after signing up or logging in (a same-site path). Without it the
	 * dialog behaves exactly as it always has: guests go on to the upload step. The public profile
	 * page `/u/{userId}` sets it so the booking is finished on the page it started from.
	 */
	returnHref?: string
	onOpenChange: (open: boolean) => void
	/**
	 * Notarization was withdrawn since the page loaded (T-007 §9): the re-check before moving on
	 * found it gone. The public profile switches to consultation-only; without it the dialog closes.
	 */
	onNotarizationWithdrawn?: () => void
}

export function ConsultationBookingDialog({ selection, ...props }: ConsultationBookingDialogProps) {
	return (
		<ConsultationBookingDialogContent
			key={
				selection
					? `${selection.enpId}:${selection.scheduledAtIso}:${selection.durationMinutes}`
					: "closed"
			}
			selection={selection}
			{...props}
		/>
	)
}

function ConsultationBookingDialogContent({
	selection,
	isLoggedIn,
	purpose = "consultation",
	returnHref,
	onOpenChange,
	onNotarizationWithdrawn,
}: ConsultationBookingDialogProps) {
	const router = useRouter()
	// Only a same-site path is ever used as the post-login destination; anything else is ignored
	// and the guest continues exactly as they do on /consultation.
	const safeReturnHref = sanitizePostLoginRedirect(returnHref)
	const isNotarization = purpose === "notarization"
	// Booking a consultation has no disclaimer to tick any more; only the notarization
	// booking still asks for it.
	const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
	const [checking, setChecking] = useState(false)
	const canContinue = (!isNotarization || disclaimerAccepted) && !checking

	async function continueTo(kind: "booking" | "login" | "register") {
		if (!selection || !canContinue) return
		if (isNotarization) {
			// T-007 §9: the ENP may have been revoked since the page loaded. Re-read before moving on.
			setChecking(true)
			const availability = await readNotarizationAvailability(selection.enpId)
			setChecking(false)
			if (availability === "withdrawn") {
				toast.message(NOTARIZATION_WITHDRAWN_MESSAGE)
				if (onNotarizationWithdrawn) onNotarizationWithdrawn()
				else onOpenChange(false)
				return
			}
		}
		writeEnpClientInviteTarget({
			enpId: selection.enpId,
			enpDisplayName: selection.enpDisplayName,
		})
		const bookingHref = consultationBookingHref({
			enpId: selection.enpId,
			enpDisplayName: selection.enpDisplayName,
			scheduledAtIso: selection.scheduledAtIso,
			durationMinutes: selection.durationMinutes,
			purpose,
		})
		const href =
			kind === "booking" ? bookingHref : consultationAuthHref(kind, safeReturnHref ?? bookingHref)
		router.push(href as Route)
	}

	return (
		<Dialog open={selection !== null} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
				{selection ? (
					<>
						<DialogHeader>
							<DialogTitle>
								{isNotarization ? "Book a notarization" : "Book a consultation"}
							</DialogTitle>
							<DialogDescription>
								{isNotarization ? "Notarization" : "Remote consultation"} with{" "}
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
								{isNotarization
									? "Upload your documents for this ENP on the next step."
									: "You can attach documents for the lawyer on the next step."}
							</p>
						</div>

						{isNotarization ? (
							<ConsultationDisclaimer
								accepted={disclaimerAccepted}
								onAcceptedChange={setDisclaimerAccepted}
							/>
						) : null}

						{isLoggedIn ? (
							<DialogFooter>
								<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
									Cancel
								</Button>
								<Button type="button" disabled={!canContinue} onClick={() => void continueTo("booking")}>
									{isNotarization ? "Upload notarization documents" : "Continue booking"}
								</Button>
							</DialogFooter>
						) : (
							<div className="space-y-3">
								<p className="text-muted-foreground text-center text-xs">
									Create a free account or log in to confirm this schedule. We&apos;ll bring you{" "}
									{safeReturnHref
										? "right back to this page to finish booking."
										: isNotarization
											? "directly to upload your notarization documents for this ENP."
											: "right back to finish booking with this lawyer."}
								</p>
								<div className="flex flex-col gap-2 sm:flex-row">
									<Button
										type="button"
										className="flex-1"
										onClick={() => void continueTo("register")}
										disabled={!canContinue}
									>
										Sign up to book
									</Button>
									<Button
										type="button"
										variant="outline"
										className="flex-1"
										onClick={() => void continueTo("login")}
										disabled={!canContinue}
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
