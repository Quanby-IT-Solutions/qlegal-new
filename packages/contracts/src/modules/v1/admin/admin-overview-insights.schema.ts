import { z } from "zod"

/** Calendar month in Asia/Manila, `YYYY-MM`. */
const MonthKeySchema = z.string().regex(/^\d{4}-\d{2}$/)

export const AdminOverviewLeaderSchema = z.object({
	userId: z.string(),
	name: z.string(),
	/** Profile photo URL (`users.image`); the UI falls back to initials. */
	image: z.string().nullable(),
	role: z.enum(["enp", "lawyer", "client"]),
	/** Completed notarizations or completed consultations, depending on the board. */
	count: z.number(),
	/** Fees recorded on those acts or consultation quotes (PHP). */
	feePhp: z.number(),
})

export const AdminOverviewMonthSchema = z.object({
	month: MonthKeySchema,
	/** Completed registry acts executed in the month. */
	notarizations: z.number(),
	/** Consultation sessions that ended in the month. */
	consultations: z.number(),
	/** Succeeded payment amounts (PHP) paid in the month. */
	revenuePhp: z.number(),
	/** Accounts created in the month. */
	newUsers: z.number(),
})

export const AdminOverviewPeriodComparisonSchema = z.object({
	thisMonth: z.number(),
	lastMonth: z.number(),
})

export const AdminOverviewInsightsSchema = z.object({
	timeZone: z.string(),
	generatedAt: z.string(),
	kpis: z.object({
		/** Non-deleted accounts with an approved commission certificate. */
		activeEnps: z.number(),
		/** Non-deleted lawyer accounts (course completed or lawyer verification approved, not ENP). */
		activeLawyers: z.number(),
		/** Distinct notaries with at least one completed act this month. */
		notariesActiveThisMonth: z.number(),
		/** Distinct lawyers with at least one ended consultation this month. */
		lawyersActiveThisMonth: z.number(),
		notarizations: AdminOverviewPeriodComparisonSchema,
		consultations: AdminOverviewPeriodComparisonSchema,
		revenuePhp: AdminOverviewPeriodComparisonSchema,
		newUsers: AdminOverviewPeriodComparisonSchema,
		/** All-time completed registry acts. */
		totalNotarizations: z.number(),
		/** All-time ended consultation sessions. */
		totalConsultations: z.number(),
		/** Average recorded fee per completed act that has a fee (PHP). */
		avgNotarizationFeePhp: z.number(),
	}),
	/** Last 12 Manila calendar months, oldest first, gaps filled with zeros. */
	monthly: z.array(AdminOverviewMonthSchema),
	/** Top 3 by completed notarizations (all time). */
	topNotaries: z.array(AdminOverviewLeaderSchema),
	/** Top 3 by ended consultations (all time). */
	topConsultants: z.array(AdminOverviewLeaderSchema),
	/** Completed notarizations by act type (all time). */
	actTypes: z.array(z.object({ actType: z.string(), count: z.number() })),
	/** Bookings by status (all time, notarization and consultation). */
	appointmentStatuses: z.array(z.object({ status: z.string(), count: z.number() })),
})

export type AdminOverviewLeader = z.infer<typeof AdminOverviewLeaderSchema>
export type AdminOverviewMonth = z.infer<typeof AdminOverviewMonthSchema>
export type AdminOverviewInsights = z.infer<typeof AdminOverviewInsightsSchema>
