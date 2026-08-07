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

import type {
	Appointment,
	AppointmentListResponse,
	AppointmentStatusCounts,
	UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { TokenCoinMark } from "@/features/tokens/components/token-coin-mark"

import { AppointmentStatusBarChart } from "./enp-activity-charts"
import { BentoSectionTitle, VizBentoTile } from "./enp-dashboard-bento"

type SavedPaymentCredit = AppointmentListResponse["savedPaymentCredit"]

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`
}

function formatTokens(amount: number): string {
	return amount.toLocaleString("en-PH", { maximumFractionDigits: 2 })
}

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
	savedPaymentCredit,
	appointmentsLoading,
}: {
	profile: UserProfile
	appointments: Appointment[]
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	savedPaymentCredit?: SavedPaymentCredit
	appointmentsLoading: boolean
}) {
	const [nowMs] = React.useState(() => Date.now())
	const openAppointments = appointments.filter(isOpenAppointment)
	const quoteAppointments = appointments.filter(
		appointment =>
			appointment.status === "quote_sent" &&
			typeof appointment.quoteTotalPhp === "number" &&
			appointment.quoteTotalPhp > 0
	)
	const pendingPaymentTotal = quoteAppointments.reduce(
		(sum, appointment) => sum + (appointment.quoteTotalPhp ?? 0),
		0
	)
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
	const actionItems = [
		identityVerificationRequired
			? {
					label: "Complete KYC",
					detail: "Verify your identity before booking or joining sessions.",
					href: "/profile?focus=kyc" as Route,
				}
			: null,
		quoteAppointments.length > 0
			? {
					label: "Pay booking quote",
					detail: `${quoteAppointments.length} quote${quoteAppointments.length === 1 ? "" : "s"} awaiting payment.`,
					href: bookAppointmentHref("appointments") as Route,
				}
			: null,
		nextSession
			? {
					label:
						nextSession.status === "in_session" ? "Join active session" : "Prepare for session",
					detail: `${nextSession.enpName} · ${formatSessionTime(nextSession.scheduledAt)}`,
					href: bookAppointmentHref("appointments") as Route,
				}
			: null,
	].filter((item): item is { label: string; detail: string; href: Route } => Boolean(item))

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<BentoSectionTitle icon={Calendar03FreeIcons}>Principal workspace</BentoSectionTitle>
				<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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

					<VizBentoTile fillHeight label="Payments & receipts" icon={CalendarUserFreeIcons}>
						{appointmentsLoading ? (
							<div className="bg-muted/40 min-h-[132px] animate-pulse rounded-xl" aria-hidden />
						) : (
							<div className="space-y-3">
								<div>
									<p className="text-2xl font-bold tabular-nums">
										{formatPhp(pendingPaymentTotal)}
									</p>
									<p className="text-muted-foreground text-xs">pending quote payment</p>
								</div>
								{savedPaymentCredit &&
								(savedPaymentCredit.availableTokens ?? savedPaymentCredit.amountTokens) > 0 ? (
									<div className="flex items-center gap-3 rounded-xl border px-3 py-2">
										<TokenCoinMark size="md" className="size-12 sm:size-14" />
										<div className="min-w-0">
											<p className="text-muted-foreground text-[0.65rem] tracking-wide uppercase">
												Available tokens
											</p>
											<p className="font-poppins text-lg font-semibold tabular-nums">
												{formatTokens(
													savedPaymentCredit.availableTokens ?? savedPaymentCredit.amountTokens
												)}
											</p>
											{savedPaymentCredit.amountTokens > 0 ? (
												<p className="text-muted-foreground text-[0.7rem]">
													{formatTokens(savedPaymentCredit.amountTokens)} from cancelled bookings
												</p>
											) : null}
										</div>
									</div>
								) : null}
								<Link
									href={bookAppointmentHref("appointments") as Route}
									className={buttonVariants({ variant: "outline", size: "sm" })}
								>
									View receipts
								</Link>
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
								<p className="text-foreground text-lg font-semibold">
									{formatSessionTime(nextSession.scheduledAt)}
								</p>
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
								<Badge variant={identityStatusTone(profile.identityStatus)}>
									{identityStatusLabel(profile.identityStatus)}
								</Badge>
								{profile.identityStatus === "verified" ? (
									<Badge variant="outline">
										{profile.identityVerificationValidityDays}-day reverification window
									</Badge>
								) : null}
							</div>
							<p className="text-muted-foreground text-sm leading-relaxed">
								{profile.identityStatus === "verified"
									? "Your identity is verified. You can book notaries and use secure messaging across qLegal."
									: "Complete liveness check and upload a valid government ID to book sessions and message your notary."}
							</p>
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
													? "shrink-0 font-medium text-emerald-600 dark:text-emerald-400"
													: "shrink-0 font-medium text-amber-600 dark:text-amber-400"
											}
										>
											{step.done ? "Complete" : "Pending"}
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
								description="View, schedule, and join your notary sessions."
							/>
							<QuickActionRow
								href="/messages"
								icon={Message01FreeIcons}
								title="Messages"
								description="Talk to your notary and follow up on documents."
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
