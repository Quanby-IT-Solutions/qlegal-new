import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { and, count, desc, eq, isNull, ne, notInArray } from "drizzle-orm"

import type {
	ListEnpReviewsInput,
	ListEnpReviewsResult,
	ListMyPendingEnpReviewsResult,
	MyEnpReview,
	SubmitEnpReviewInput,
} from "@repo/contracts"
import { appointments, enpReviews, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	buildEnpReviewSummary,
	enpReviewIneligibleReason,
	maskReviewerName,
	type EnpReviewIneligibleReason,
} from "./lib/enp-review-policy"

type ReviewRow = typeof enpReviews.$inferSelect

const PENDING_LIMIT = 50

const INELIGIBLE_MESSAGES: Record<EnpReviewIneligibleReason, string> = {
	not_client: "Only the client who booked this appointment can rate the notary.",
	not_ended: "You can rate the notary once the session has ended.",
	self_booking: "You cannot rate your own session.",
	not_reviewable_kind: "This session type cannot be rated.",
	split_child: "Rate the notary from the main appointment.",
}

function toMyReview(row: ReviewRow): MyEnpReview {
	return {
		id: row.id,
		appointmentId: row.appointmentId,
		enpUserId: row.enpUserId,
		rating: row.rating,
		comment: row.comment,
		appointmentPurpose: row.appointmentPurpose,
		sessionMode: row.sessionMode,
		createdAt: row.createdAt.toISOString(),
	}
}

function isUniqueViolation(error: unknown): boolean {
	const code = (error as { code?: string; cause?: { code?: string } } | null)?.code
	const causeCode = (error as { cause?: { code?: string } } | null)?.cause?.code
	return code === "23505" || causeCode === "23505"
}

@Injectable()
export class EnpReviewsService {
	private readonly log = new Logger(EnpReviewsService.name)

	async submit(callerUserId: string, input: SubmitEnpReviewInput): Promise<MyEnpReview> {
		const [appointment] = await db
			.select({
				id: appointments.id,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
				status: appointments.status,
				kind: appointments.kind,
				parentAppointmentId: appointments.parentAppointmentId,
				appointmentPurpose: appointments.appointmentPurpose,
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!appointment) throw new NotFoundException("Appointment not found.")

		const reason = enpReviewIneligibleReason({ callerUserId, ...appointment })
		if (reason === "not_client") throw new ForbiddenException(INELIGIBLE_MESSAGES[reason])
		if (reason) throw new BadRequestException(INELIGIBLE_MESSAGES[reason])

		const comment = input.comment?.trim() || null
		try {
			const [row] = await db
				.insert(enpReviews)
				.values({
					appointmentId: appointment.id,
					enpUserId: appointment.enpUserId,
					clientUserId: appointment.clientUserId,
					rating: input.rating,
					comment,
					appointmentPurpose: appointment.appointmentPurpose,
					sessionMode: appointment.sessionMode,
				})
				.returning()
			if (!row) throw new Error("Insert returned no row")
			this.log.log(`ENP review ${row.id} submitted for appointment ${appointment.id}`)
			return toMyReview(row)
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ConflictException("You have already rated this session.")
			}
			throw error
		}
	}

	async getMine(callerUserId: string, appointmentId: string): Promise<MyEnpReview | null> {
		const [row] = await db
			.select()
			.from(enpReviews)
			.where(
				and(eq(enpReviews.appointmentId, appointmentId), eq(enpReviews.clientUserId, callerUserId))
			)
			.limit(1)
		return row ? toMyReview(row) : null
	}

	async listMyPending(callerUserId: string): Promise<ListMyPendingEnpReviewsResult> {
		const rated = await db
			.select({ appointmentId: enpReviews.appointmentId, rating: enpReviews.rating })
			.from(enpReviews)
			.where(eq(enpReviews.clientUserId, callerUserId))

		const ratedIds = rated.map(r => r.appointmentId)
		const rows = await db
			.select({
				appointmentId: appointments.id,
				enpUserId: appointments.enpUserId,
				enpName: users.name,
				title: appointments.title,
				appointmentPurpose: appointments.appointmentPurpose,
				sessionMode: appointments.sessionMode,
				scheduledAt: appointments.scheduledAt,
				updatedAt: appointments.updatedAt,
			})
			.from(appointments)
			.innerJoin(users, eq(users.id, appointments.enpUserId))
			.where(
				and(
					eq(appointments.clientUserId, callerUserId),
					ne(appointments.enpUserId, callerUserId),
					eq(appointments.status, "ended"),
					ne(appointments.kind, "commission_hearing"),
					isNull(appointments.parentAppointmentId),
					ratedIds.length ? notInArray(appointments.id, ratedIds) : undefined
				)
			)
			.orderBy(desc(appointments.updatedAt))
			.limit(PENDING_LIMIT)

		return {
			items: rows.map(r => ({
				appointmentId: r.appointmentId,
				enpUserId: r.enpUserId,
				enpName: r.enpName,
				title: r.title,
				appointmentPurpose: r.appointmentPurpose,
				sessionMode: r.sessionMode,
				scheduledAt: r.scheduledAt.toISOString(),
				endedAt: r.updatedAt.toISOString(),
			})),
			rated,
		}
	}

	async listForEnp(input: ListEnpReviewsInput): Promise<ListEnpReviewsResult> {
		const [counts, rows] = await Promise.all([
			db
				.select({ rating: enpReviews.rating, count: count() })
				.from(enpReviews)
				.where(eq(enpReviews.enpUserId, input.enpUserId))
				.groupBy(enpReviews.rating),
			db
				.select({
					id: enpReviews.id,
					rating: enpReviews.rating,
					comment: enpReviews.comment,
					appointmentPurpose: enpReviews.appointmentPurpose,
					sessionMode: enpReviews.sessionMode,
					createdAt: enpReviews.createdAt,
					reviewerName: users.name,
				})
				.from(enpReviews)
				.leftJoin(users, eq(users.id, enpReviews.clientUserId))
				.where(eq(enpReviews.enpUserId, input.enpUserId))
				.orderBy(desc(enpReviews.createdAt))
				.limit(input.limit)
				.offset(input.offset),
		])

		return {
			summary: buildEnpReviewSummary(counts),
			items: rows.map(r => {
				const { displayName, initials } = maskReviewerName(r.reviewerName)
				return {
					id: r.id,
					reviewerDisplayName: displayName,
					reviewerInitials: initials,
					rating: r.rating,
					comment: r.comment,
					appointmentPurpose: r.appointmentPurpose,
					sessionMode: r.sessionMode,
					createdAt: r.createdAt.toISOString(),
				}
			}),
		}
	}
}
