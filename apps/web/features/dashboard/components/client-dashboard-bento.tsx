"use client"

import Link from "next/link"
import {
	Calendar03FreeIcons,
	CalendarUserFreeIcons,
	CheckmarkCircleFreeIcons,
	Message01FreeIcons,
} from "@hugeicons/core-free-icons"

import type { AppointmentStatusCounts, UserProfile } from "@repo/contracts"

import {
	AppointmentPipelineChart,
	AppointmentStatusBarChart,
	MetricDonutChart,
} from "./enp-activity-charts"
import {
	activityBentoGridClass,
	BentoCell,
	BentoSectionTitle,
	VizBentoTile,
} from "./enp-dashboard-bento"
import { IdentityVerificationSection } from "./identity-verification-section"

const VIZ_COLORS = {
	violet: "#8b5cf6",
	emerald: "#10b981",
	amber: "#f59e0b",
} as const

export function ClientActivityBento({
	profile,
	appointmentStatusCounts,
	appointmentsLoading,
}: {
	profile: UserProfile
	appointmentStatusCounts: AppointmentStatusCounts | undefined
	appointmentsLoading: boolean
}) {
	const counts = appointmentStatusCounts
	const total = counts?.all ?? 0
	const upcoming = counts ? counts.pending + counts.confirmed + counts.in_session : 0
	const awaiting = counts ? counts.pending + counts.quote_sent : 0
	const completed = counts?.ended ?? 0
	const active = counts ? counts.confirmed + counts.in_session : 0

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<BentoSectionTitle icon={Calendar03FreeIcons}>Your activity</BentoSectionTitle>
				<div className={activityBentoGridClass}>
					<BentoCell className="sm:col-span-2 lg:col-span-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
						<VizBentoTile
							fillHeight
							label="Appointments"
							icon={CalendarUserFreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div className="bg-muted/40 min-h-[200px] animate-pulse rounded-xl" aria-hidden />
							) : (
								<AppointmentStatusBarChart statusCounts={counts} />
							)}
						</VizBentoTile>
					</BentoCell>

					<BentoCell className="lg:col-span-3 lg:col-start-6 lg:row-start-1">
						<VizBentoTile
							fillHeight
							label="Upcoming"
							icon={Calendar03FreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div
									className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full"
									aria-hidden
								/>
							) : (
								<MetricDonutChart
									value={upcoming}
									max={Math.max(total, 1)}
									color={VIZ_COLORS.violet}
									centerCaption="upcoming"
								/>
							)}
						</VizBentoTile>
					</BentoCell>

					<BentoCell className="lg:col-span-4 lg:col-start-9 lg:row-start-1">
						<VizBentoTile
							fillHeight
							label="Awaiting response"
							icon={Message01FreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div
									className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full"
									aria-hidden
								/>
							) : (
								<MetricDonutChart
									value={awaiting}
									max={Math.max(awaiting, total, 1)}
									color={VIZ_COLORS.amber}
									centerCaption="waiting"
								/>
							)}
						</VizBentoTile>
					</BentoCell>

					<BentoCell className="lg:col-span-3 lg:col-start-6 lg:row-start-2">
						<VizBentoTile
							fillHeight
							label="Completed"
							icon={CheckmarkCircleFreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div
									className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full"
									aria-hidden
								/>
							) : (
								<MetricDonutChart
									value={completed}
									max={Math.max(total, 1)}
									color={VIZ_COLORS.emerald}
									centerCaption="ended"
								/>
							)}
						</VizBentoTile>
					</BentoCell>

					<BentoCell className="lg:col-span-4 lg:col-start-9 lg:row-start-2">
						<VizBentoTile
							fillHeight
							label="Active now"
							icon={CalendarUserFreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div
									className="bg-muted/40 mx-auto size-[108px] animate-pulse rounded-full"
									aria-hidden
								/>
							) : (
								<MetricDonutChart
									value={active}
									max={Math.max(active, total, 1)}
									color={VIZ_COLORS.emerald}
									centerCaption="in session"
								/>
							)}
						</VizBentoTile>
					</BentoCell>

					<BentoCell className="sm:col-span-2 lg:col-span-12 lg:row-start-3">
						<VizBentoTile
							fillHeight
							label="Booking pipeline"
							icon={Calendar03FreeIcons}
							href="/appointments"
						>
							{appointmentsLoading ? (
								<div className="bg-muted/40 h-[120px] animate-pulse rounded-xl" aria-hidden />
							) : (
								<AppointmentPipelineChart statusCounts={counts} />
							)}
						</VizBentoTile>
					</BentoCell>
				</div>
			</section>

			<IdentityVerificationSection profile={profile} />
		</div>
	)
}
