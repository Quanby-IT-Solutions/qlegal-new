"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01FreeIcons,
	Award04FreeIcons,
	Calendar03FreeIcons,
	CalendarUserFreeIcons,
	CheckmarkCircleFreeIcons,
	Message01FreeIcons,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment, AppointmentStatusCounts, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { identityReverificationBadgeLabel } from "@/features/kyc/lib/identity-reverification-copy"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { AppointmentStatusBarChart } from "./enp-activity-charts"
import { BentoSectionTitle, VizBentoTile } from "./enp-dashboard-bento"

function formatSessionTime(value: string): string {
	return new Intl.DateTimeFormat("en-PH", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(new Date(value))
}

function isOpenAppointment(appointment: Appointment): boolean {
	return (
		appointment.status !== "cancelled" &&
		appointment.status !== "declined" &&
		appointment.status !== "ended"
	)
}

function ClientCardEmpty({ children }: { children: React.ReactNode }) {
	return (
		<div className="text-muted-foreground border-border/60 bg-muted/20 flex min-h-[132px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs leading-relaxed">
			{children}
		</div>
	)
}

function identityStatusTone(
	status: UserProfile["identityStatus"]
): "default" | "secondary" | "destructive" | "outline" {
	switch (status) {
		case "verified":
			return "default"
		case "pending":
			return "secondary"
		case "rejected":
		case "expired":
			return "destructive"
		default:
			return "outline"
	}
}

function identitySteps(profile: UserProfile) {
	const verified = profile.identityStatus === "verified"
	const pending = profile.identityStatus === "pending"
	return [
		{ label: "Liveness check", done: verified || pending },
		{ label: "Government ID upload", done: verified || pending },
		{ label: "Identity verification", done: verified },
	]
}

function identityStatusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "Under review"
		case "rejected":
			return "Retry needed"
		case "expired":
			return "Expired"
		default:
			return "Action required"
	}
}

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]

function QuickActionRow({
	href,
	external = false,
	icon,
	title,
	description,
}: {
	href: Route
	external?: boolean
	icon: HugeIcon
	title: string
	description: string
}) {
	return (
		<Link
			href={href}
			target={external ? "_blank" : undefined}
			rel={external ? "noopener noreferrer" : undefined}
			className="border-border/70 hover:border-primary/30 hover:bg-muted/40 group flex min-w-0 items-center gap-2.5 rounded-lg border p-2.5 transition-colors"
		>
			<span className="bg-primary/10 text-primary inline-flex size-8 shrink-0 items-center justify-center rounded-lg">
				<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-sm leading-snug font-semibold break-words">{title}</span>
				<span className="text-muted-foreground block text-xs leading-relaxed break-words">
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-colors"
				strokeWidth={2}
			/>
		</Link>
	)
}

export function ClientActivityBento({
	profile,
	appointments,
	appointmentStatusCounts,
	appointmentsLoading,
}: {
	profile: UserProfile
	appointments: Appointment[]
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	appointmentsLoading: boolean
}) {
	const [nowMs] = React.useState(() => Date.now())
	const openAppointments = appointments.filter(isOpenAppointment)
	const nextSession =
		openAppointments
			.filter(appointment => new Date(appointment.scheduledAt).getTime() >= nowMs - 60 * 60 * 1000)
			.sort(
				(left, right) =>
					new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
			)[0] ?? null
	const signedCount = appointments.filter(appointment => appointment.status === "ended").length
	const uploadedDocumentCount = appointments.reduce(
		(sum, appointment) => sum + appointment.documentsCount,
		0
	)
	const readyDocumentCount = appointments
		.filter(appointment =>
			["quote_sent", "confirmed", "in_session", "ended"].includes(appointment.status)
		)
		.reduce((sum, appointment) => sum + appointment.documentsCount, 0)
	const identityVerificationRequired = profile.identityStatus !== "verified"
	const identityStepsState = identitySteps(profile)

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<BentoSectionTitle icon={Calendar03FreeIcons}>My workspace</BentoSectionTitle>
				{profile.firmBranding?.name ? (
					<p className="text-muted-foreground text-sm">
						Client of{" "}
						<span className="text-foreground font-medium">{profile.firmBranding.name}</span>
					</p>
				) : null}
				<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
					<VizBentoTile fillHeight label="Action required" icon={Message01FreeIcons}>
						{appointmentsLoading ? (
							<div className="bg-muted/40 min-h-[132px] animate-pulse rounded-xl" aria-hidden />
						) : identityVerificationRequired ? (
							<div className="from-primary/10 via-background to-background border-primary/20 space-y-3 rounded-xl border bg-linear-to-br p-4 shadow-sm">
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<p className="text-primary text-[0.65rem] font-semibold tracking-[0.18em] uppercase">
											{identityStatusLabel(profile.identityStatus)}
										</p>
										<p className="mt-2 text-base leading-tight font-semibold">
											Verification pending in profile
										</p>
										<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
											Open your profile to continue KYC and unlock bookings, uploads, and sessions.
										</p>
									</div>
									<span className="bg-background/80 text-primary flex size-10 shrink-0 items-center justify-center rounded-full border shadow-sm">
										<HugeiconsIcon
											icon={Shield01FreeIcons}
											className="size-5"
											strokeWidth={2}
											aria-hidden
										/>
									</span>
								</div>

								<div className="flex flex-wrap gap-2">
									{identityStepsState.map(step => (
										<Badge
											key={step.label}
											variant={step.done ? "default" : "outline"}
											className={cn(
												"rounded-full px-2.5 py-1 text-[0.65rem] tracking-wide uppercase",
												step.done
													? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
													: "text-muted-foreground"
											)}
										>
											{step.label}
										</Badge>
									))}
								</div>

								<Link
									href={"/profile?focus=kyc" as Route}
									className={cn(
										buttonVariants({ size: "sm" }),
										"w-full justify-between rounded-xl px-4 py-2.5 shadow-sm"
									)}
								>
									<span>Continue verification</span>
									<HugeiconsIcon
										icon={ArrowRight01FreeIcons}
										className="size-4"
										strokeWidth={2}
										aria-hidden
									/>
								</Link>
							</div>
						) : (
							<ClientCardEmpty>No pending actions right now</ClientCardEmpty>
						)}
					</VizBentoTile>

					<VizBentoTile fillHeight label="Document progress" icon={CheckmarkCircleFreeIcons}>
						{appointmentsLoading ? (
							<div className="bg-muted/40 min-h-[132px] animate-pulse rounded-xl" aria-hidden />
						) : (
							<div className="space-y-3">
								<div className="flex items-center justify-between gap-3">
									<span className="text-muted-foreground text-sm">Uploaded</span>
									<span className="font-semibold tabular-nums">{uploadedDocumentCount}</span>
								</div>
								<div className="flex items-center justify-between gap-3">
									<span className="text-muted-foreground text-sm">Ready / reviewed</span>
									<span className="font-semibold tabular-nums">{readyDocumentCount}</span>
								</div>
								<div className="flex items-center justify-between gap-3">
									<span className="text-muted-foreground text-sm">Completed sessions</span>
									<span className="font-semibold tabular-nums">{signedCount}</span>
								</div>
							</div>
						)}
					</VizBentoTile>

					<VizBentoTile
						fillHeight
						label="Next session"
						icon={Calendar03FreeIcons}
						href={bookAppointmentHref("appointments") as Route}
					>
						{appointmentsLoading ? (
							<div className="bg-muted/40 min-h-[132px] animate-pulse rounded-xl" aria-hidden />
						) : nextSession ? (
							<div className="space-y-3">
								<div>
									<p className="truncate text-sm font-semibold">{nextSession.enpName}</p>
									<p className="text-muted-foreground text-xs">
										{NOTARIZATION_TYPE_LABELS[nextSession.notarizationType]}
									</p>
								</div>
								{HIDE_SCHEDULE_TIMES ? null : (
									<p className="text-foreground text-lg font-semibold">
										{formatSessionTime(nextSession.scheduledAt)}
									</p>
								)}
								<p className="text-muted-foreground text-xs leading-relaxed">{nextSession.title}</p>
							</div>
						) : (
							<ClientCardEmpty>No upcoming session scheduled</ClientCardEmpty>
						)}
					</VizBentoTile>
				</div>
			</section>

			<section className="space-y-3">
				<div className="grid gap-4 xl:grid-cols-3">
					<VizBentoTile
						fillHeight
						label="Appointments"
						icon={CalendarUserFreeIcons}
						href={bookAppointmentHref("appointments") as Route}
						className="min-h-[360px]"
					>
						{appointmentsLoading ? (
							<div
								className="bg-muted/40 h-full min-h-[190px] animate-pulse rounded-xl"
								aria-hidden
							/>
						) : (
							<AppointmentStatusBarChart
								statusCounts={appointmentStatusCounts}
								className="h-full"
							/>
						)}
					</VizBentoTile>

					<VizBentoTile
						fillHeight
						label="Identity verification"
						icon={Shield01FreeIcons}
						href={profilePath(profile.role, { focus: "kyc" })}
						className="min-h-[360px]"
					>
						<div className="flex h-full min-h-0 flex-col gap-4">
							<div className="flex flex-wrap items-center gap-2">
								{isIdentityBlockedAsDuplicate(profile) ? (
									<Badge variant="destructive">Blocked</Badge>
								) : (
									<Badge variant={identityStatusTone(profile.identityStatus)}>
										{identityStatusLabel(profile.identityStatus)}
									</Badge>
								)}
								{profile.identityStatus === "verified" &&
								identityReverificationBadgeLabel(profile) ? (
									<Badge variant="outline">{identityReverificationBadgeLabel(profile)}</Badge>
								) : null}
							</div>
							{isIdentityBlockedAsDuplicate(profile) ? (
								<IdentityDuplicateBlockedNotice
									reference={profile.identityBlockedReference}
									showSupportLink={false}
								/>
							) : (
								profile.identityStatus === "verified" ? (
									<div className="space-y-1.5">
										<p className="text-foreground text-sm font-semibold">
											Your Identity Is Verified!
										</p>
										<p className="text-muted-foreground text-sm leading-relaxed">
											You can now book accredited Electronic Notaries Public (ENPs) for notarization
											and consult lawyers for professional advice. Enjoy secure messaging and
											convenient access to legal services all in one place with QLegal.
										</p>
									</div>
								) : (
									<p className="text-muted-foreground text-sm leading-relaxed">
										Complete liveness check and upload a valid government ID to book sessions and
										message your notary.
									</p>
								)
							)}
							<ul className="divide-border/70 mt-auto divide-y rounded-lg border">
								{identitySteps(profile).map(step => (
									<li
										key={step.label}
										className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
									>
										<span className="text-muted-foreground min-w-0 break-words">{step.label}</span>
										<span
											className={
												step.done
													? "shrink-0 font-semibold text-green-600 dark:text-green-400"
													: "shrink-0 font-medium text-amber-600 dark:text-amber-400"
											}
										>
											{step.done ? "VERIFIED" : "Pending"}
										</span>
									</li>
								))}
							</ul>
						</div>
					</VizBentoTile>

					<VizBentoTile
						fillHeight
						label="Quick actions"
						icon={CheckmarkCircleFreeIcons}
						className="min-h-[360px]"
					>
						<div className="flex h-full min-h-0 flex-col gap-3">
							<QuickActionRow
								href={bookAppointmentHref("appointments") as Route}
								icon={CalendarUserFreeIcons}
								title="Appointments"
								description="View, schedule, and join consultation and notarization sessions."
							/>
							<QuickActionRow
								href="/messages"
								icon={Message01FreeIcons}
								title="QChat"
								description="Securely message your ENP, lawyers, other principals, and witnesses on the platform."
							/>
							<QuickActionRow
								href={profilePath(profile.role)}
								icon={Award04FreeIcons}
								title="Profile"
								description="Update your personal info and verification details."
							/>
							<QuickActionRow
								href={verifyDocumentPageHref({}) as Route}
								external
								icon={SecurityCheckFreeIcons}
								title="Document verifier"
								description="Confirm a notarized PDF is authentic."
							/>
						</div>
					</VizBentoTile>
				</div>
			</section>
		</div>
	)
}
