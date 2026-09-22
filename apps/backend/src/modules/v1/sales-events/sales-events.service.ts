import {
	BadRequestException,
	ConflictException,
	GoneException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
} from "@nestjs/common"
import { and, desc, eq, isNull, sql } from "drizzle-orm"

import { salesEventQrCodes, salesEvents, salesEventSignIns } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { publicAppUrl } from "@/config/env.config"

import { generateEventQrToken, hashEventQrToken } from "./lib/event-qr-token"

type SalesEventRow = typeof salesEvents.$inferSelect
type SalesEventQrRow = typeof salesEventQrCodes.$inferSelect
type SalesEventSignInRow = typeof salesEventSignIns.$inferSelect
type EventWithQr = { qr: SalesEventQrRow; event: SalesEventRow }

type ListInput = V1Inputs["salesEvent"]["list"]
type EventIdInput = V1Inputs["salesEvent"]["get"]
type CreateEventInput = V1Inputs["salesEvent"]["create"]
type UpdateEventInput = V1Inputs["salesEvent"]["update"]
type CreateQrInput = V1Inputs["salesEvent"]["createQr"]
type TokenInput = V1Inputs["salesEvent"]["resolvePublic"]

type EventDetail = V1Outputs["salesEvent"]["get"]
type EventListRow = V1Outputs["salesEvent"]["list"][number]
type EventStats = V1Outputs["salesEvent"]["stats"]
type PublicResolve = V1Outputs["salesEvent"]["resolvePublic"]
type PublicSignIn = V1Outputs["salesEvent"]["signInPublic"]

export type SalesEventSignInActor = {
	userId: string
	ipAddress?: string | null
	userAgent?: string | null
}

const INVALID_QR_MESSAGE = "Event QR link not found"

@Injectable()
export class SalesEventsService {
	async list(input: ListInput = {}): Promise<EventListRow[]> {
		const events =
			input.status === undefined
				? await db.select().from(salesEvents).orderBy(desc(salesEvents.createdAt))
				: await db
						.select()
						.from(salesEvents)
						.where(eq(salesEvents.status, input.status))
						.orderBy(desc(salesEvents.createdAt))
		if (events.length === 0) return []

		const [qrs, signIns] = await Promise.all([
			db.select().from(salesEventQrCodes),
			db.select().from(salesEventSignIns),
		])

		return events.map(event =>
			this.toListRow(
				event,
				qrs.find(qr => qr.eventId === event.id && !qr.revokedAt) ?? null,
				signIns.filter(signIn => signIn.eventId === event.id)
			)
		)
	}

	async get(input: EventIdInput): Promise<EventDetail> {
		const event = await this.getEventOrThrow(input.id)
		return this.toDetail(event, await this.getActiveQr(event.id), await this.getEventSignIns(event.id))
	}

	async create(input: CreateEventInput, actorId: string): Promise<EventDetail> {
		const [event] = await db
			.insert(salesEvents)
			.values({
				name: input.name,
				description: input.description ?? null,
				location: input.location ?? null,
				startsAt: toDateOrNull(input.startsAt),
				endsAt: toDateOrNull(input.endsAt),
				status: input.status ?? "draft",
				createdByUserId: actorId,
				updatedByUserId: actorId,
				updatedAt: new Date(),
			})
			.returning()
		if (!event) throw new InternalServerErrorException("Sales event creation failed")
		return this.toDetail(event, null, [])
	}

	async update(input: UpdateEventInput, actorId: string): Promise<EventDetail> {
		await this.getEventOrThrow(input.id)
		const patch: Partial<typeof salesEvents.$inferInsert> = {
			updatedByUserId: actorId,
			updatedAt: new Date(),
		}
		if ("name" in input) patch.name = input.name
		if ("description" in input) patch.description = input.description ?? null
		if ("location" in input) patch.location = input.location ?? null
		if ("startsAt" in input) patch.startsAt = toDateOrNull(input.startsAt)
		if ("endsAt" in input) patch.endsAt = toDateOrNull(input.endsAt)
		if ("status" in input) patch.status = input.status

		const [event] = await db
			.update(salesEvents)
			.set(patch)
			.where(eq(salesEvents.id, input.id))
			.returning()
		if (!event) throw new InternalServerErrorException("Sales event update failed")
		return this.toDetail(event, await this.getActiveQr(event.id), await this.getEventSignIns(event.id))
	}

	async createQr(input: CreateQrInput, actorId: string): Promise<V1Outputs["salesEvent"]["createQr"]> {
		const event = await this.getEventOrThrow(input.id)
		if (event.status === "archived") {
			throw new ConflictException("Archived events cannot generate QR codes")
		}

		const now = new Date()
		await db
			.update(salesEventQrCodes)
			.set({ revokedAt: now, updatedAt: now })
			.where(and(eq(salesEventQrCodes.eventId, event.id), isNull(salesEventQrCodes.revokedAt)))
			.returning()

		const token = generateEventQrToken()
		const [qr] = await db
			.insert(salesEventQrCodes)
			.values({
				eventId: event.id,
				tokenHash: hashEventQrToken(token),
				createdByUserId: actorId,
				expiresAt: toDateOrNull(input.expiresAt),
				updatedAt: now,
			})
			.returning()
		if (!qr) throw new InternalServerErrorException("Sales event QR generation failed")

		return {
			eventId: event.id,
			qrCodeId: qr.id,
			url: `${publicAppUrl()}/event/${token}`,
			expiresAt: qr.expiresAt,
		}
	}

	async revokeQr(input: EventIdInput): Promise<V1Outputs["salesEvent"]["revokeQr"]> {
		await this.getEventOrThrow(input.id)
		await db
			.update(salesEventQrCodes)
			.set({ revokedAt: new Date(), updatedAt: new Date() })
			.where(and(eq(salesEventQrCodes.eventId, input.id), isNull(salesEventQrCodes.revokedAt)))
			.returning()
		return { eventId: input.id, revoked: true }
	}

	async resolvePublic(input: TokenInput): Promise<PublicResolve> {
		const { event } = await this.resolveActiveQr(input.token)
		return {
			eventName: event.name,
			description: event.description,
			location: event.location,
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			status: event.status,
			requiresAuth: true,
		}
	}

	async signInPublic(input: TokenInput, actor: SalesEventSignInActor): Promise<PublicSignIn> {
		const { qr, event } = await this.resolveActiveQr(input.token)
		const [existing] = await db
			.select()
			.from(salesEventSignIns)
			.where(and(eq(salesEventSignIns.eventId, event.id), eq(salesEventSignIns.userId, actor.userId)))
			.limit(1)

		const now = new Date()
		if (existing) {
			const [updated] = await db
				.update(salesEventSignIns)
				.set({
					lastSeenAt: now,
					lastIpAddress: actor.ipAddress ?? null,
					lastUserAgent: actor.userAgent ?? null,
					scanCount: sql<number>`${salesEventSignIns.scanCount} + 1`,
					updatedAt: now,
				})
				.where(eq(salesEventSignIns.id, existing.id))
				.returning()
			const row = updated ?? { ...existing, scanCount: existing.scanCount + 1, lastSeenAt: now }
			return this.toPublicSignIn(event, row, true)
		}

		const [created] = await db
			.insert(salesEventSignIns)
			.values({
				eventId: event.id,
				qrCodeId: qr.id,
				userId: actor.userId,
				firstSignedInAt: now,
				lastSeenAt: now,
				firstIpAddress: actor.ipAddress ?? null,
				lastIpAddress: actor.ipAddress ?? null,
				firstUserAgent: actor.userAgent ?? null,
				lastUserAgent: actor.userAgent ?? null,
				updatedAt: now,
			})
			.returning()
		if (!created) throw new InternalServerErrorException("Sales event sign-in failed")
		return this.toPublicSignIn(event, created, false)
	}

	async stats(input: EventIdInput): Promise<EventStats> {
		await this.getEventOrThrow(input.id)
		const rows = await this.getEventSignIns(input.id)
		return this.toStats(input.id, rows)
	}

	private async resolveActiveQr(token: string): Promise<EventWithQr> {
		const tokenHash = hashEventQrToken(token)
		const [row] = await db
			.select({ qr: salesEventQrCodes, event: salesEvents })
			.from(salesEventQrCodes)
			.innerJoin(salesEvents, eq(salesEvents.id, salesEventQrCodes.eventId))
			.where(eq(salesEventQrCodes.tokenHash, tokenHash))
			.limit(1)
		if (!row) throw new NotFoundException(INVALID_QR_MESSAGE)
		this.assertQrUsable(row.qr, row.event)
		return row
	}

	private assertQrUsable(qr: SalesEventQrRow, event: SalesEventRow) {
		if (qr.revokedAt) throw new NotFoundException(INVALID_QR_MESSAGE)
		if (qr.expiresAt && qr.expiresAt.getTime() <= Date.now()) {
			throw new GoneException("Event QR link has expired")
		}
		if (event.status === "archived" || event.status === "ended") {
			throw new GoneException("Event QR link is no longer active")
		}
		if (event.status === "draft") {
			throw new BadRequestException("Event is not active")
		}
	}

	private async getEventOrThrow(id: string): Promise<SalesEventRow> {
		const [event] = await db.select().from(salesEvents).where(eq(salesEvents.id, id)).limit(1)
		if (!event) throw new NotFoundException("Sales event not found")
		return event
	}

	private async getActiveQr(eventId: string): Promise<SalesEventQrRow | null> {
		const [qr] = await db
			.select()
			.from(salesEventQrCodes)
			.where(and(eq(salesEventQrCodes.eventId, eventId), isNull(salesEventQrCodes.revokedAt)))
			.limit(1)
		return qr ?? null
	}

	private async getEventSignIns(eventId: string): Promise<SalesEventSignInRow[]> {
		return db
			.select()
			.from(salesEventSignIns)
			.where(eq(salesEventSignIns.eventId, eventId))
			.orderBy(desc(salesEventSignIns.firstSignedInAt))
	}

	private toListRow(
		event: SalesEventRow,
		activeQrCode: SalesEventQrRow | null,
		signIns: SalesEventSignInRow[]
	): EventListRow {
		return {
			id: event.id,
			name: event.name,
			description: event.description,
			location: event.location,
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			status: event.status,
			createdAt: event.createdAt,
			updatedAt: event.updatedAt,
			uniqueSignIns: signIns.length,
			scanCount: this.scanCount(signIns),
			activeQrCode: activeQrCode ? this.toQrMetadata(activeQrCode) : null,
		}
	}

	private toDetail(
		event: SalesEventRow,
		activeQrCode: SalesEventQrRow | null,
		signIns: SalesEventSignInRow[]
	): EventDetail {
		return {
			...event,
			uniqueSignIns: signIns.length,
			scanCount: this.scanCount(signIns),
			activeQrCode: activeQrCode ? this.toQrMetadata(activeQrCode) : null,
		}
	}

	private toQrMetadata(qr: SalesEventQrRow) {
		return {
			id: qr.id,
			eventId: qr.eventId,
			expiresAt: qr.expiresAt,
			revokedAt: qr.revokedAt,
			createdAt: qr.createdAt,
			updatedAt: qr.updatedAt,
		}
	}

	private toPublicSignIn(
		event: SalesEventRow,
		row: Pick<SalesEventSignInRow, "userId" | "firstSignedInAt" | "lastSeenAt" | "scanCount">,
		alreadySignedIn: boolean
	): PublicSignIn {
		return {
			eventId: event.id,
			eventName: event.name,
			userId: row.userId,
			signedInAt: alreadySignedIn ? row.lastSeenAt : row.firstSignedInAt,
			alreadySignedIn,
			scanCount: row.scanCount,
		}
	}

	private toStats(eventId: string, rows: SalesEventSignInRow[]): EventStats {
		const todayStart = new Date()
		todayStart.setHours(0, 0, 0, 0)
		const last24HourStart = new Date(Date.now() - 24 * 60 * 60 * 1000)
		const buckets = new Map<string, { startedAt: Date; uniqueSignIns: number; scanCount: number }>()

		for (const row of rows) {
			const startedAt = new Date(row.firstSignedInAt)
			startedAt.setMinutes(0, 0, 0)
			const label = startedAt.toISOString().slice(11, 16)
			const existing = buckets.get(startedAt.toISOString()) ?? {
				startedAt,
				uniqueSignIns: 0,
				scanCount: 0,
			}
			existing.uniqueSignIns += 1
			existing.scanCount += row.scanCount
			buckets.set(startedAt.toISOString(), existing)
		}

		const uniqueSignIns = rows.length
		const scanCount = this.scanCount(rows)
		return {
			eventId,
			uniqueSignIns,
			scanCount,
			todaySignIns: rows.filter(row => row.firstSignedInAt >= todayStart).length,
			last24HourSignIns: rows.filter(row => row.firstSignedInAt >= last24HourStart).length,
			scanToUniqueRate: scanCount === 0 ? 0 : Number(((uniqueSignIns / scanCount) * 100).toFixed(2)),
			buckets: Array.from(buckets.values())
				.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
				.map(bucket => ({
					label: bucket.startedAt.toISOString().slice(11, 16),
					startedAt: bucket.startedAt,
					uniqueSignIns: bucket.uniqueSignIns,
					scanCount: bucket.scanCount,
				})),
		}
	}

	private scanCount(rows: SalesEventSignInRow[]): number {
		return rows.reduce((sum, row) => sum + row.scanCount, 0)
	}
}

function toDateOrNull(value: string | Date | null | undefined): Date | null {
	if (!value) return null
	return value instanceof Date ? value : new Date(value)
}
