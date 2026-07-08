"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Calendar03FreeIcons,
	CalendarUserFreeIcons,
	CheckmarkCircleFreeIcons,
	Message01FreeIcons,
} from "@hugeicons/core-free-icons"

import type { Appointment, AppointmentListResponse, UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

import { BentoSectionTitle, VizBentoTile } from "./enp-dashboard-bento"
import { IdentityVerificationSection } from "./identity-verification-section"

type SavedPaymentCredit = AppointmentListResponse["savedPaymentCredit"]

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`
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

export function ClientActivityBento({
	profile,
	appointments,
	savedPaymentCredit,
	appointmentsLoading,
}: {
	profile: UserProfile
	appointments: Appointment[]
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
	const actionItems = [
		profile.identityStatus !== "verified"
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
					href: "/appointments" as Route,
				}
			: null,
		nextSession
			? {
					label:
						nextSession.status === "in_session" ? "Join active session" : "Prepare for session",
					detail: `${nextSession.enpName} · ${formatSessionTime(nextSession.scheduledAt)}`,
					href: "/appointments" as Route,
				}
			: null,
	].filter((item): item is { label: string; detail: string; href: Route } => Boolean(item))

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<BentoSectionTitle icon={Calendar03FreeIcons}>Principal workspace</BentoSectionTitle>
				<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
					<VizBentoTile
						fillHeight
						label="Action required"
						icon={Message01FreeIcons}
						href="/appointments"
					>
						{appointmentsLoading ? (
							<div className="bg-muted/40 min-h-[132px] animate-pulse rounded-xl" aria-hidden />
						) : actionItems.length > 0 ? (
							<div className="space-y-3">
								{actionItems.slice(0, 3).map(item => (
									<Link key={item.label} href={item.href} className="block rounded-lg">
										<p className="text-sm font-semibold">{item.label}</p>
										<p className="text-muted-foreground text-xs leading-relaxed">{item.detail}</p>
									</Link>
								))}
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
								{savedPaymentCredit && savedPaymentCredit.amountPhp > 0 ? (
									<p className="text-muted-foreground text-xs leading-relaxed">
										{formatPhp(savedPaymentCredit.amountPhp)} saved credit available.
									</p>
								) : null}
								<Link
									href="/appointments"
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
						href="/appointments"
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

			<IdentityVerificationSection profile={profile} />
		</div>
	)
}
