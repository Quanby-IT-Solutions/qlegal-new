import { oc } from "@orpc/contract"
import { z } from "zod"

export const LivekitUsageMonthInputSchema = z.object({
	month: z
		.union([z.literal("all"), z.string().regex(/^\d{4}-\d{2}$/)])
		.optional()
		.describe('YYYY-MM calendar month, or "all" for full history (default: all)'),
})

export const LivekitUsageSummarySchema = z.object({
	webrtcBillableMinutes: z.number().int().nonnegative(),
	egressBillableMinutes: z.number().int().nonnegative(),
	estimatedCostPhp: z.number().nonnegative(),
	appointmentCount: z.number().int().nonnegative(),
})

export const LivekitUsageAppointmentRowSchema = z.object({
	appointmentId: z.string(),
	title: z.string(),
	scheduledAt: z.string().nullable(),
	webrtcBillableMinutes: z.number().int().nonnegative(),
	egressBillableMinutes: z.number().int().nonnegative(),
	/** WebRTC + egress billable minutes (connection + recording). */
	totalBillableMinutes: z.number().int().nonnegative(),
	participantCount: z.number().int().nonnegative(),
	estimatedCostPhp: z.number().nonnegative(),
	finalizedAt: z.string().nullable(),
})

export const LivekitUsageEnpListResultSchema = z.object({
	month: z.string(),
	summary: LivekitUsageSummarySchema,
	appointments: z.array(LivekitUsageAppointmentRowSchema),
})

export const LivekitUsageAppointmentDetailInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const LivekitParticipantUsageRowSchema = z.object({
	participantUserId: z.string(),
	displayName: z.string(),
	participantRole: z.string(),
	joinedAt: z.string(),
	leftAt: z.string().nullable(),
	billableMinutes: z.number().int().nonnegative(),
})

export const LivekitRoomUsageSnapshotSchema = z.object({
	webrtcBillableMinutes: z.number().int().nonnegative(),
	egressBillableMinutes: z.number().int().nonnegative(),
	estimatedBandwidthGb: z.number().nullable(),
	estimatedCostPhp: z.number().nonnegative(),
	finalizedAt: z.string().nullable(),
})

export const LivekitUsageAppointmentDetailResultSchema = z.object({
	appointmentId: z.string(),
	title: z.string(),
	scheduledAt: z.string().nullable(),
	roomUsage: LivekitRoomUsageSnapshotSchema.nullable(),
	participants: z.array(LivekitParticipantUsageRowSchema),
})

export const LivekitUsageAdminEnpRowSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	enpEmail: z.string(),
	webrtcBillableMinutes: z.number().int().nonnegative(),
	egressBillableMinutes: z.number().int().nonnegative(),
	estimatedCostPhp: z.number().nonnegative(),
	appointmentCount: z.number().int().nonnegative(),
	appointments: z.array(LivekitUsageAppointmentRowSchema),
})

export const LivekitUsageAdminListResultSchema = z.object({
	month: z.string(),
	enpRows: z.array(LivekitUsageAdminEnpRowSchema),
})

export type LivekitUsageEnpListResult = z.infer<typeof LivekitUsageEnpListResultSchema>
export type LivekitUsageAppointmentDetailResult = z.infer<
	typeof LivekitUsageAppointmentDetailResultSchema
>
export type LivekitUsageAdminListResult = z.infer<typeof LivekitUsageAdminListResultSchema>

export const livekitUsageContract = {
	listForEnp: oc
		.route({
			method: "GET",
			path: "/livekit-usage/enp",
			summary: "ENP monthly LiveKit usage rollup",
			tags: ["LiveKit Usage"],
		})
		.input(LivekitUsageMonthInputSchema)
		.output(LivekitUsageEnpListResultSchema),

	getAppointmentDetail: oc
		.route({
			method: "GET",
			path: "/livekit-usage/appointments/{appointmentId}",
			summary: "Per-appointment LiveKit usage detail",
			tags: ["LiveKit Usage"],
		})
		.input(LivekitUsageAppointmentDetailInputSchema)
		.output(LivekitUsageAppointmentDetailResultSchema),

	listForAdmin: oc
		.route({
			method: "GET",
			path: "/livekit-usage/admin",
			summary: "Admin ENP LiveKit usage rollup by month",
			tags: ["LiveKit Usage"],
		})
		.input(LivekitUsageMonthInputSchema)
		.output(LivekitUsageAdminListResultSchema),
}
