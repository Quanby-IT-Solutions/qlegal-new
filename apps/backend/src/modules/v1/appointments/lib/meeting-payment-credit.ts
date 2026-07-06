import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"

import { appointments, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { settlementFieldsForApi } from "@/modules/v1/payments/lib/payment-settlement"

import { meetingPaymentCreditCoversQuote } from "./meeting-payment-credit.utils"

type MeetingPaymentIntentRow = typeof paymentIntents.$inferSelect

export { meetingPaymentCreditCoversQuote }

export type ReleasedPaymentCreditStatus = "on_hold" | "applied"

export interface ReleasedPaymentCreditForAppointment {
	amountPhp: number
	status: ReleasedPaymentCreditStatus
	settlementStatus: ReturnType<typeof settlementFieldsForApi>["settlementStatus"]
	settlementDueAt: string | null
	settledAt: string | null
	appliedToAppointmentId?: string
	appliedToAppointmentTitle?: string
	appliedAt?: string
}

export interface AppliedSavedPaymentCreditForAppointment {
	amountPhp: number
	releasedFromAppointmentId: string | null
	releasedFromAppointmentTitle: string | null
	appliedAt: string | null
	settlementStatus: ReturnType<typeof settlementFieldsForApi>["settlementStatus"]
	settlementDueAt: string | null
	settledAt: string | null
}

function readMetadataString(metadata: unknown, key: string): string | null {
	if (!metadata || typeof metadata !== "object") return null
	const record = metadata as Record<string, unknown>
	const value = record[key]
	return typeof value === "string" && value.trim() ? value.trim() : null
}

function readReleasedFromAppointmentId(metadata: unknown): string | null {
	return readMetadataString(metadata, "releasedFromAppointmentId")
}

function readEnpCancelCreditAppliedAt(metadata: unknown): string | null {
	return readMetadataString(metadata, "enpCancelCreditAppliedAt")
}

export function releasedFromAppointmentIdFromIntent(
	intent: Pick<MeetingPaymentIntentRow, "metadata">
): string | null {
	return readReleasedFromAppointmentId(intent.metadata)
}

export function intentPaidWithSavedPaymentCreditPhp(
	intent: MeetingPaymentIntentRow | null,
	appointmentId: string
): number | null {
	if (!intent || intent.status !== "succeeded") return null
	const releasedFrom = readReleasedFromAppointmentId(intent.metadata)
	const appliedAt = readEnpCancelCreditAppliedAt(intent.metadata)
	if (!appliedAt && (!releasedFrom || releasedFrom === appointmentId)) return null
	return Math.floor(intent.amount)
}

export function shapeSavedPaymentCreditFromIntent(
	row: MeetingPaymentIntentRow,
	opts?: { status?: ReleasedPaymentCreditStatus }
): ReleasedPaymentCreditForAppointment {
	const settlement = settlementFieldsForApi(row)
	const appliedAt = readEnpCancelCreditAppliedAt(row.metadata)
	return {
		amountPhp: Math.floor(row.amount),
		status: opts?.status ?? "on_hold",
		settlementStatus: settlement.settlementStatus,
		settlementDueAt: settlement.settlementDueAt,
		settledAt: settlement.settledAt,
		...(appliedAt ? { appliedAt } : {}),
	}
}

/** Client's reusable balance after ENP cancellation(s) — latest intent + total on hold. */
export async function loadClientSavedPaymentCredit(userId: string): Promise<{
	amountPhp: number
	totalAmountPhp: number
	status: ReleasedPaymentCreditStatus
	settlementStatus: ReleasedPaymentCreditForAppointment["settlementStatus"]
	settlementDueAt: string | null
	settledAt: string | null
} | null> {
	const rows = await db
		.select()
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.userId, userId),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded"),
				isNull(paymentIntents.appointmentId),
				isNull(paymentIntents.consumedAt)
			)
		)
		.orderBy(desc(paymentIntents.paidAt))

	if (!rows.length) return null

	const totalAmountPhp = rows.reduce((sum, row) => sum + Math.floor(row.amount), 0)
	const latest = shapeSavedPaymentCreditFromIntent(rows[0]!, { status: "on_hold" })
	return {
		amountPhp: latest.amountPhp,
		totalAmountPhp,
		status: "on_hold",
		settlementStatus: latest.settlementStatus,
		settlementDueAt: latest.settlementDueAt,
		settledAt: latest.settledAt,
	}
}

async function loadAppointmentTitlesByIds(
	appointmentIds: string[]
): Promise<Map<string, string>> {
	if (!appointmentIds.length) return new Map()

	const rows = await db
		.select({ id: appointments.id, title: appointments.title })
		.from(appointments)
		.where(inArray(appointments.id, appointmentIds))

	return new Map(rows.map(row => [row.id, row.title]))
}

/** Batch-load saved payment credits released by ENP cancel for appointment list/detail. */
export async function loadReleasedPaymentCreditsByAppointmentIds(
	appointmentIds: string[]
): Promise<Map<string, ReleasedPaymentCreditForAppointment>> {
	if (!appointmentIds.length) return new Map()

	const idSet = new Set(appointmentIds)
	const map = new Map<string, ReleasedPaymentCreditForAppointment>()

	const releasedFromFilters = appointmentIds.map(
		id => sql`${paymentIntents.metadata}->>'releasedFromAppointmentId' = ${id}`
	)

	const creditRows = await db
		.select()
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded"),
				or(...releasedFromFilters)
			)
		)
		.orderBy(desc(paymentIntents.paidAt))

	const titleIds = new Set<string>()
	for (const row of creditRows) {
		const releasedFrom = readReleasedFromAppointmentId(row.metadata)
		if (!releasedFrom || !idSet.has(releasedFrom) || map.has(releasedFrom)) continue

		const appliedTo = row.appointmentId
		if (appliedTo && appliedTo !== releasedFrom) {
			titleIds.add(appliedTo)
		}
	}

	const titleMap = await loadAppointmentTitlesByIds([...titleIds])

	for (const row of creditRows) {
		const releasedFrom = readReleasedFromAppointmentId(row.metadata)
		if (!releasedFrom || !idSet.has(releasedFrom) || map.has(releasedFrom)) continue

		const appliedTo = row.appointmentId
		if (appliedTo && appliedTo !== releasedFrom) {
			const shaped = shapeSavedPaymentCreditFromIntent(row, { status: "applied" })
			map.set(releasedFrom, {
				...shaped,
				status: "applied",
				appliedToAppointmentId: appliedTo,
				appliedToAppointmentTitle: titleMap.get(appliedTo) ?? "your next booking",
				appliedAt: readEnpCancelCreditAppliedAt(row.metadata) ?? shaped.appliedAt,
			})
			continue
		}

		if (!appliedTo) {
			map.set(releasedFrom, shapeSavedPaymentCreditFromIntent(row, { status: "on_hold" }))
		}
	}

	const attached = await db
		.select()
		.from(paymentIntents)
		.where(
			and(
				inArray(paymentIntents.appointmentId, appointmentIds),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded")
			)
		)

	for (const row of attached) {
		const appointmentId = row.appointmentId
		if (!appointmentId || !idSet.has(appointmentId) || map.has(appointmentId)) continue
		map.set(appointmentId, shapeSavedPaymentCreditFromIntent(row, { status: "on_hold" }))
	}

	return map
}

/** Batch-load appointments paid using saved credit from a prior ENP cancellation. */
export async function loadAppliedSavedPaymentCreditsByAppointmentIds(
	appointmentIds: string[]
): Promise<Map<string, AppliedSavedPaymentCreditForAppointment>> {
	if (!appointmentIds.length) return new Map()

	const rows = await db
		.select()
		.from(paymentIntents)
		.where(
			and(
				inArray(paymentIntents.appointmentId, appointmentIds),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded")
			)
		)
		.orderBy(desc(paymentIntents.paidAt))

	const map = new Map<string, AppliedSavedPaymentCreditForAppointment>()
	const releasedFromIds = new Set<string>()

	for (const row of rows) {
		const appointmentId = row.appointmentId
		if (!appointmentId || map.has(appointmentId)) continue

		const amountPhp = intentPaidWithSavedPaymentCreditPhp(row, appointmentId)
		if (!amountPhp) continue

		const releasedFrom = readReleasedFromAppointmentId(row.metadata)
		if (releasedFrom) releasedFromIds.add(releasedFrom)

		const settlement = settlementFieldsForApi(row)
		map.set(appointmentId, {
			amountPhp,
			releasedFromAppointmentId: releasedFrom,
			releasedFromAppointmentTitle: null,
			appliedAt: readEnpCancelCreditAppliedAt(row.metadata),
			settlementStatus: settlement.settlementStatus,
			settlementDueAt: settlement.settlementDueAt,
			settledAt: settlement.settledAt,
		})
	}

	if (!releasedFromIds.size) return map

	const titleMap = await loadAppointmentTitlesByIds([...releasedFromIds])
	for (const [appointmentId, credit] of map) {
		if (!credit.releasedFromAppointmentId) continue
		map.set(appointmentId, {
			...credit,
			releasedFromAppointmentTitle:
				titleMap.get(credit.releasedFromAppointmentId) ?? "a cancelled booking",
		})
	}

	return map
}

/** Succeeded meeting fee payment released after ENP cancel — reusable on a future quote. */
export async function findUnappliedMeetingPaymentCredit(
	userId: string
): Promise<MeetingPaymentIntentRow | null> {
	const [row] = await db
		.select()
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.userId, userId),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded"),
				isNull(paymentIntents.appointmentId),
				isNull(paymentIntents.consumedAt)
			)
		)
		.orderBy(desc(paymentIntents.paidAt))
		.limit(1)
	return row ?? null
}

export async function releaseMeetingPaymentCreditAfterEnpCancel(input: {
	intent: MeetingPaymentIntentRow
	cancelledAppointmentId: string
	reason: string
}): Promise<MeetingPaymentIntentRow> {
	const now = new Date()
	const existingMeta =
		input.intent.metadata && typeof input.intent.metadata === "object"
			? (input.intent.metadata as Record<string, unknown>)
			: {}

	const [updated] = await db
		.update(paymentIntents)
		.set({
			appointmentId: null,
			metadata: {
				...existingMeta,
				enpCancelCredit: true,
				releasedFromAppointmentId: input.cancelledAppointmentId,
				releasedAt: now.toISOString(),
				releaseReason: input.reason.slice(0, 500),
			},
			updatedAt: now,
		})
		.where(eq(paymentIntents.id, input.intent.id))
		.returning()

	if (!updated) return input.intent
	return updated
}

export async function attachMeetingPaymentCreditToAppointment(input: {
	intent: MeetingPaymentIntentRow
	appointmentId: string
	appointmentTitle: string
}): Promise<MeetingPaymentIntentRow> {
	const now = new Date()
	const existingMeta =
		input.intent.metadata && typeof input.intent.metadata === "object"
			? (input.intent.metadata as Record<string, unknown>)
			: {}

	const [updated] = await db
		.update(paymentIntents)
		.set({
			appointmentId: input.appointmentId,
			description: `Meeting session fees · ${input.appointmentTitle}`,
			metadata: {
				...existingMeta,
				enpCancelCreditAppliedAt: now.toISOString(),
				appliedToAppointmentId: input.appointmentId,
			},
			updatedAt: now,
		})
		.where(eq(paymentIntents.id, input.intent.id))
		.returning()

	if (!updated) return input.intent
	return updated
}
