"use client"

import * as React from "react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"
import {
	ConsultationBookingDialog,
	type ConsultationBookingSelection,
} from "@/features/consultation/components/consultation-booking-dialog"
import {
	buildConsultationSlotSelection,
	ConsultationScheduleGrid,
} from "@/features/consultation/components/consultation-schedule-grid"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"
import { NOTARIZATION_WITHDRAWN_MESSAGE } from "@/features/consultation/lib/notarization-availability"

import {
	offeredPurposes,
	publicProfileBookReturnHref,
	type PublicProfileOffers,
} from "../lib/public-profile-links"
import { PUBLIC_PROFILE_BOOKING_ANCHOR } from "./public-profile-actions"
import { usePublicProfileIntent } from "./public-profile-intent-provider"

export const SLOT_TAKEN_MESSAGE = "That time was just taken. Please pick another."
export const SLOT_CHECK_FAILED_MESSAGE = "We couldn't check that time. Please pick a time again."
export const FIRM_CLIENT_MESSAGE = "This professional can't be booked from your account."
export { NOTARIZATION_WITHDRAWN_MESSAGE }

/** The server refuses a signed-in client whose firm context does not pair with this professional. */
function isFirmPairingRefusal(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const { code, status } = error as { code?: unknown; status?: unknown }
	return code === "FORBIDDEN" || status === 403
}

const PURPOSE_LABEL: Record<BookingPurpose, string> = {
	notarization: "Notarization",
	consultation: "Consultation",
}

function bookingHeading(purposes: BookingPurpose[], displayName: string): string {
	if (purposes.length > 1) return `Book ${displayName}`
	return purposes[0] === "notarization" ? "Book a notarization" : "Book a consultation"
}

/**
 * The booking card. The grid and the dialog are the shipped `/consultation` ones, untouched: this
 * only adds the Notarization | Consultation switch around them, and the way back from sign-in.
 */
export function PublicProfileBooking({
	profile,
	initialPurpose,
	isLoggedIn,
	isOwner,
}: {
	profile: { id: string; displayName: string; offers: PublicProfileOffers }
	initialPurpose: BookingPurpose
	isLoggedIn: boolean
	isOwner: boolean
}) {
	// Set when the dialog's re-check finds notarization gone before the page itself refreshes.
	const [notarizationGone, setNotarizationGone] = React.useState(false)
	const purposes = offeredPurposes(
		notarizationGone ? { ...profile.offers, notarization: false } : profile.offers
	)
	const [purpose, setPurpose] = React.useState<BookingPurpose>(initialPurpose)
	const [selection, setSelection] = React.useState<ConsultationBookingSelection | null>(null)
	const { intent, consumeIntent } = usePublicProfileIntent()
	const [notarizationWithdrawn, setNotarizationWithdrawn] = React.useState(false)

	// A refreshed page (`PublicProfileFreshness`) can drop a purpose that is open on screen, e.g.
	// after a certificate revoke (T-007). Fall back to what is still offered, drop any half-chosen
	// slot, and say why once.
	const purposesKey = purposes.join("|")
	React.useEffect(() => {
		if (purposes.length === 0 || purposes.includes(purpose)) return
		setSelection(null)
		if (purpose === "notarization") setNotarizationWithdrawn(true)
		setPurpose(purposes[0]!)
		// eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the offered list
	}, [purposesKey, purpose])

	// ---- Back from sign-in with `?action=book&purpose=…&slot=…` ----------------------------
	const bookIntent = intent?.action === "book" ? intent : null
	const [switchedFor, setSwitchedFor] = React.useState<typeof bookIntent>(null)
	const intentPurpose = bookIntent?.purpose ?? purpose
	const purposeReady = !bookIntent || intentPurpose === purpose

	React.useEffect(() => {
		if (!bookIntent || switchedFor === bookIntent) return
		setSwitchedFor(bookIntent)
		if (bookIntent.purpose && bookIntent.purpose !== purpose) {
			setSelection(null)
			setPurpose(bookIntent.purpose)
		}
	}, [bookIntent, purpose, switchedFor])

	// The same query (and cache entry) the grid reads: no extra request, same slot rules.
	const slotsQ = useEnpOpenSlotsQuery(profile.id, {
		purpose,
		enabled: Boolean(bookIntent) && purposeReady,
	})

	React.useEffect(() => {
		if (!bookIntent || !purposeReady || switchedFor !== bookIntent) return
		if (slotsQ.isPending || slotsQ.isFetching) return
		consumeIntent()
		const data = slotsQ.data
		const slot = bookIntent.slot
		if (slotsQ.isError) {
			// The check itself failed, so we do not know the time is gone. No dialog on a guess.
			toast.error(SLOT_CHECK_FAILED_MESSAGE)
			return
		}
		if (!data || !slot || !data.slots.includes(slot)) {
			// Gone, past or malformed: no dialog. The grid is already on screen to pick again.
			toast.message(SLOT_TAKEN_MESSAGE)
			return
		}
		setSelection({
			...buildConsultationSlotSelection({
				iso: slot,
				timeZone: data.timeZone,
				durationMinutes: data.slotDurationMinutes,
			}),
			enpId: profile.id,
			enpDisplayName: profile.displayName,
		})
	}, [
		bookIntent,
		consumeIntent,
		profile.displayName,
		profile.id,
		purposeReady,
		slotsQ.data,
		slotsQ.isError,
		slotsQ.isFetching,
		slotsQ.isPending,
		switchedFor,
	])

	// Same query key as the grid, so this adds no request: it only lets the card say, in plain
	// words, that a firm-context client cannot book this professional.
	const accessQ = useEnpOpenSlotsQuery(profile.id, {
		purpose,
		enabled: isLoggedIn && !isOwner,
	})
	const firmClientRefused = isLoggedIn && !isOwner && isFirmPairingRefusal(accessQ.error)

	if (purposes.length === 0) return null

	return (
		<Card
			id={PUBLIC_PROFILE_BOOKING_ANCHOR}
			aria-labelledby="public-profile-booking-heading"
			role="region"
			className="scroll-mt-28"
		>
			<CardHeader className="gap-3">
				<h2 id="public-profile-booking-heading" className="text-base font-medium">
					{bookingHeading(purposes, profile.displayName)}
				</h2>
				{purposes.length > 1 ? (
					<Tabs
						value={purpose}
						onValueChange={value => {
							setSelection(null)
							setPurpose(value as BookingPurpose)
						}}
					>
						<TabsList className="h-11 w-full md:w-fit">
							{purposes.map(item => (
								<TabsTrigger key={item} value={item} className="md:px-6">
									{PURPOSE_LABEL[item]}
								</TabsTrigger>
							))}
						</TabsList>
					</Tabs>
				) : null}
			</CardHeader>
			<CardContent className="space-y-3">
				{notarizationWithdrawn ? (
					<p
						role="status"
						className="bg-muted/60 text-foreground flex items-start gap-2 rounded-lg px-3 py-2 text-sm"
					>
						<HugeiconsIcon
							icon={InformationCircleIcon}
							className="mt-0.5 size-4 shrink-0"
							strokeWidth={1.8}
						/>
						{NOTARIZATION_WITHDRAWN_MESSAGE}
					</p>
				) : null}
				{isOwner ? (
					<p className="text-muted-foreground text-sm">
						This is how clients see your schedule. You can&apos;t book yourself.
					</p>
				) : null}
				{firmClientRefused ? (
					<p role="status" className="text-muted-foreground text-sm">
						{FIRM_CLIENT_MESSAGE}
					</p>
				) : (
					<div inert={isOwner}>
						<ConsultationScheduleGrid
							key={purpose}
							enpId={profile.id}
							purpose={purpose}
							onSelectSlot={slot =>
								setSelection({ ...slot, enpId: profile.id, enpDisplayName: profile.displayName })
							}
						/>
					</div>
				)}
			</CardContent>
			{isOwner || firmClientRefused ? null : (
				<ConsultationBookingDialog
					selection={selection}
					isLoggedIn={isLoggedIn}
					purpose={purpose}
					returnHref={
						selection
							? publicProfileBookReturnHref({
									userId: profile.id,
									purpose,
									scheduledAtIso: selection.scheduledAtIso,
								})
							: undefined
					}
					onOpenChange={open => {
						if (!open) setSelection(null)
					}}
					onNotarizationWithdrawn={() => setNotarizationGone(true)}
				/>
			)}
		</Card>
	)
}
