import { and, asc, eq, inArray } from "drizzle-orm"

import {
	appointments,
	clientProfiles,
	documentReviewOffers,
	documentReviewRequests,
	enpProfiles,
	users,
} from "@repo/db/schema"

import type { EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import { publicAppUrl } from "@/config/env.config"

import { enpGovernmentIdNotice, type EnpGovernmentIdNoticeKind } from "./enp-government-id-notice"
import { governmentIdGraceDaysForRole } from "./government-id-expiry-grace"
import {
	deriveGovernmentIdValidation,
	governmentIdValidationInputFromProfile,
	type GovernmentIdValidation,
} from "./government-id-expiry-validation"

const OPEN_APPOINTMENT_STATUSES = ["pending", "quote_sent", "confirmed", "in_session"] as const
const OPEN_REVIEW_STATUSES = ["open", "pending", "quote_sent", "approved"] as const

type NoticeTarget = {
	kind: "appointment" | "review"
	id: string
	enpUserIds: string[]
	clientUserId: string
	title: string
	scheduledAt: Date | null
	previous: string | null
	href: string
}

function copyFor(
	kind: EnpGovernmentIdNoticeKind,
	validUntil: string | null,
	withinGrace: boolean
): {
	heading: string
	intro: string
} {
	if (kind === "reverified") {
		return {
			heading: "Client identity is current again",
			intro: validUntil
				? `The client's government ID is current again (valid until ${validUntil}). A paused quote or held appointment on this booking can continue.`
				: "The client's government ID is current again. A paused quote or held appointment on this booking can continue.",
		}
	}
	if (kind === "lapses_before_session") {
		return {
			heading: "Client ID will lapse before the session",
			intro: `The client's government ID is valid until ${validUntil ?? "the date on file"}, which is before this session. They need to renew it and verify again before the session.`,
		}
	}
	if (withinGrace) {
		return {
			heading: "Client government ID has expired",
			intro: validUntil
				? `The client's government ID expired (valid until ${validUntil}). New quotes and sessions are still allowed during the grace period. They are paused only after that grace ends.`
				: "The client's government ID has expired. New quotes and sessions are still allowed during the grace period.",
		}
	}
	return {
		heading: "Client government ID has expired",
		intro: validUntil
			? `The client's government ID expired (valid until ${validUntil}). New quotes and new sessions are paused until they verify again. A session that already started can finish.`
			: "The client's government ID has expired. New quotes and new sessions are paused until they verify again.",
	}
}

async function validationByUser(userIds: string[]): Promise<Map<string, GovernmentIdValidation>> {
	const ids = [...new Set(userIds)]
	if (ids.length === 0) return new Map()
	const [enps, clients] = await Promise.all([
		db
			.select({
				userId: enpProfiles.userId,
				governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: enpProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: enpProfiles.governmentIdExpiryNoticeSnoozeUntil,
				governmentIdExpiryKind: enpProfiles.governmentIdExpiryKind,
				identityStatus: enpProfiles.identityStatus,
				governmentIdReviewStatus: enpProfiles.governmentIdReviewStatus,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, ids)),
		db
			.select({
				userId: clientProfiles.userId,
				governmentIdValidUntil: clientProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: clientProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: clientProfiles.governmentIdExpiryNoticeSnoozeUntil,
				governmentIdExpiryKind: clientProfiles.governmentIdExpiryKind,
				identityStatus: clientProfiles.identityStatus,
				governmentIdReviewStatus: clientProfiles.governmentIdReviewStatus,
			})
			.from(clientProfiles)
			.where(inArray(clientProfiles.userId, ids)),
	])
	const enpById = new Map(enps.map(row => [row.userId, row]))
	const clientById = new Map(clients.map(row => [row.userId, row]))
	const validations = new Map<string, GovernmentIdValidation>()
	for (const userId of ids) {
		const row = enpById.get(userId) ?? clientById.get(userId)
		if (!row) continue
		const role = enpById.has(userId) ? "enp" : "client"
		validations.set(
			userId,
			deriveGovernmentIdValidation(
				governmentIdValidationInputFromProfile(row),
				new Date(),
				governmentIdGraceDaysForRole(role)
			)
		)
	}
	return validations
}

export async function notifyEnpsOfClientGovernmentId(email: EmailAdapter): Promise<number> {
	const [appointmentRows, reviewRows] = await Promise.all([
		db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				title: appointments.title,
				scheduledAt: appointments.scheduledAt,
				previous: appointments.clientGovIdEnpNotice,
				status: appointments.status,
			})
			.from(appointments)
			.where(inArray(appointments.status, [...OPEN_APPOINTMENT_STATUSES]))
			.orderBy(asc(appointments.clientGovIdEnpNotice), asc(appointments.createdAt))
			.limit(500),
		db
			.select({
				id: documentReviewRequests.id,
				enpUserId: documentReviewRequests.enpUserId,
				clientUserId: documentReviewRequests.clientUserId,
				title: documentReviewRequests.title,
				scheduledAt: documentReviewRequests.quoteScheduledAt,
				previous: documentReviewRequests.clientGovIdEnpNotice,
			})
			.from(documentReviewRequests)
			.where(inArray(documentReviewRequests.status, [...OPEN_REVIEW_STATUSES]))
			.orderBy(
				asc(documentReviewRequests.clientGovIdEnpNotice),
				asc(documentReviewRequests.createdAt)
			)
			.limit(500),
	])

	const reviewIds = reviewRows.map(row => row.id)
	const offerRows =
		reviewIds.length === 0
			? []
			: await db
					.select({
						reviewRequestId: documentReviewOffers.reviewRequestId,
						enpUserId: documentReviewOffers.enpUserId,
					})
					.from(documentReviewOffers)
					.where(
						and(
							inArray(documentReviewOffers.reviewRequestId, reviewIds),
							eq(documentReviewOffers.status, "active")
						)
					)

	const offerEnps = new Map<string, string[]>()
	for (const offer of offerRows) {
		const list = offerEnps.get(offer.reviewRequestId) ?? []
		list.push(offer.enpUserId)
		offerEnps.set(offer.reviewRequestId, list)
	}

	const targets: NoticeTarget[] = [
		...appointmentRows.map(row => ({
			kind: "appointment" as const,
			id: row.id,
			enpUserIds: [row.enpUserId],
			clientUserId: row.clientUserId,
			title: row.title,
			scheduledAt:
				row.status === "pending" || row.status === "quote_sent" ? row.scheduledAt : row.scheduledAt,
			previous: row.previous,
			href: `${publicAppUrl()}/appointments/${row.id}`,
		})),
		...reviewRows.flatMap(row => {
			const enpUserIds = [
				...new Set([row.enpUserId, ...(offerEnps.get(row.id) ?? [])].filter(Boolean)),
			] as string[]
			if (enpUserIds.length === 0) return []
			return [
				{
					kind: "review" as const,
					id: row.id,
					enpUserIds,
					clientUserId: row.clientUserId,
					title: row.title,
					scheduledAt: row.scheduledAt,
					previous: row.previous,
					href: `${publicAppUrl()}/upload-document/${row.id}`,
				},
			]
		}),
	]

	const validations = await validationByUser(targets.map(target => target.clientUserId))
	const enpIds = [...new Set(targets.flatMap(target => target.enpUserIds))]
	const clientIds = [...new Set(targets.map(target => target.clientUserId))]
	const people =
		enpIds.length + clientIds.length === 0
			? []
			: await db
					.select({ id: users.id, email: users.email, name: users.name })
					.from(users)
					.where(inArray(users.id, [...new Set([...enpIds, ...clientIds])]))
	const personById = new Map(people.map(person => [person.id, person]))

	let sent = 0
	for (const target of targets) {
		const validation = validations.get(target.clientUserId)
		if (!validation) continue
		const notice = enpGovernmentIdNotice({
			validation,
			scheduledAt: target.scheduledAt,
			previous: target.previous,
		})
		if (!notice) continue
		const clientName = personById.get(target.clientUserId)?.name?.trim() || "The client"
		const copy = copyFor(notice, validation.governmentIdExpiry, validation.withinGrace)
		let delivered = false
		for (const enpUserId of target.enpUserIds) {
			const to = personById.get(enpUserId)?.email?.trim()
			if (!to) continue
			try {
				await email.sendTransactional(to, "client_government_id_enp_notice", {
					heading: copy.heading,
					intro: copy.intro,
					clientName,
					bookingTitle: target.title,
					validUntil: validation.governmentIdExpiry ?? "",
					href: target.href,
				})
				delivered = true
			} catch (error) {
				console.error(
					`[notifyEnpsOfClientGovernmentId] email failed enp=${enpUserId} ${target.kind}=${target.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}
		if (!delivered) continue
		const now = new Date()
		if (target.kind === "appointment") {
			await db
				.update(appointments)
				.set({ clientGovIdEnpNotice: notice, updatedAt: now })
				.where(eq(appointments.id, target.id))
		} else {
			await db
				.update(documentReviewRequests)
				.set({ clientGovIdEnpNotice: notice, updatedAt: now })
				.where(eq(documentReviewRequests.id, target.id))
		}
		sent += 1
	}
	return sent
}
