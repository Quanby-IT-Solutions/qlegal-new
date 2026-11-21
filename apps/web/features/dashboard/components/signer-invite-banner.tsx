"use client"

import type { Route } from "next"
import Link from "next/link"
import { Clock01Icon, SignatureFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import { signerUsesIenSigningPath, type Appointment, type UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { surfaceMark, surfaceText } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import type { IenGuestSessionState } from "@/features/appointments/components/ien-guest-session-status-card"
import { viewerSessionEntry } from "@/features/appointments/lib/viewer-session-entry"

function notaryLabel(name: string | null | undefined): string {
	const trimmed = name?.trim()
	if (!trimmed) return "Notary not assigned"
	if (/^atty\.?\s/i.test(trimmed)) return trimmed
	return `Atty. ${trimmed}`
}

function scheduleLabel(iso: string): string | null {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return format(date, HIDE_SCHEDULE_TIMES ? "EEE, MMM d, yyyy" : "EEE, MMM d, yyyy · h:mm a")
}

/**
 * Pending signer invites (the viewer is an invited guest principal or witness), shown above the
 * dashboard stats with a button straight to the next step: `/ien-sign` for in-person seats, the
 * lobby for video seats. An invite drops off once the viewer has signed or the session closed.
 */
export function SignerInviteBanner({
	appointments,
	profile,
	signingStates,
}: {
	appointments: readonly Appointment[]
	profile: UserProfile
	signingStates: ReadonlyMap<string, IenGuestSessionState>
}) {
	const invites = appointments
		.filter(
			appointment =>
				appointment.viewerIsGuestInvitee === true &&
				(signingStates.get(appointment.id) === "sign" ||
					signingStates.get(appointment.id) === "waiting")
		)
		.map(appointment => ({
			appointment,
			entry: viewerSessionEntry(appointment, {
				userId: profile.id,
				role: profile.role,
				viewerAwaitingAssignment: signingStates.get(appointment.id) === "waiting",
			}),
		}))
		.filter(
			(invite): invite is { appointment: Appointment; entry: NonNullable<typeof invite.entry> } =>
				invite.entry !== null
		)
		.toSorted(
			(left, right) =>
				new Date(left.appointment.scheduledAt).getTime() -
				new Date(right.appointment.scheduledAt).getTime()
		)

	if (invites.length === 0) return null

	return (
		<section
			aria-labelledby="signer-invites-heading"
			className="border-border bg-card rounded-xl border p-4 sm:p-5"
		>
			<h2
				id="signer-invites-heading"
				className={cn("flex items-center gap-2 text-sm font-medium", surfaceText.crimson)}
			>
				<HugeiconsIcon icon={SignatureFreeIcons} className="size-4" strokeWidth={2} aria-hidden />
				{invites.length === 1
					? "You’re invited to sign"
					: `You’re invited to sign ${invites.length} documents`}
			</h2>
			<ul className="mt-2">
				{invites.map(({ appointment, entry }) => {
					const roleLabel = appointment.viewerInviteRole === "principal" ? "Principal" : "Witness"
					const inPerson = signerUsesIenSigningPath(
						appointment.sessionMode,
						appointment.viewerAppearanceMode
					)
					const when = scheduleLabel(appointment.scheduledAt)
					return (
						<li
							key={appointment.id}
							className="border-border flex flex-col gap-3 border-b py-4 last:border-b-0 last:pb-0 sm:flex-row sm:items-center"
						>
							<span
								className={cn(
									"flex size-10 shrink-0 items-center justify-center rounded-lg",
									surfaceMark.crimson
								)}
							>
								<HugeiconsIcon
									icon={SignatureFreeIcons}
									className="size-5"
									strokeWidth={2}
									aria-hidden
								/>
							</span>
							<div className="min-w-0 flex-1">
								<p className={cn("font-semibold break-words", surfaceText.navy)}>
									{appointment.title}
								</p>
								<p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
									<span className={cn("rounded-md px-1.5 py-0.5 font-medium", surfaceMark.crimson)}>
										as {roleLabel}
									</span>
									<span className="break-words">{notaryLabel(appointment.enpName)}</span>
									{when ? <span>{when}</span> : null}
									<span className={cn("rounded-md px-1.5 py-0.5", surfaceMark.teal)}>
										{inPerson ? "In person" : "Online"}
									</span>
								</p>
							</div>
							<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
								<Link
									href={`/appointments/${appointment.id}` as Route}
									className={cn(
										buttonVariants({ variant: "outline", size: "sm" }),
										"w-full sm:w-auto"
									)}
								>
									View details
								</Link>
								{entry.kind === "waiting" ? (
									<span
										role="status"
										title="The notary has not assigned you to the document yet. This updates on its own."
										className={cn(
											buttonVariants({ variant: "secondary", size: "sm" }),
											"pointer-events-none w-full sm:w-auto sm:min-w-32"
										)}
									>
										<HugeiconsIcon
											icon={Clock01Icon}
											className="size-4"
											strokeWidth={2}
											aria-hidden
										/>
										Waiting for notary
									</span>
								) : (
									<Link
										href={entry.href}
										className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto sm:min-w-32")}
									>
										{entry.kind === "sign" ? "Proceed to signing" : "Join session"}
									</Link>
								)}
							</div>
						</li>
					)
				})}
			</ul>
		</section>
	)
}
