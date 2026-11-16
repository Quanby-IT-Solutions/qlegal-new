import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common"
import { createHmac, randomUUID } from "node:crypto"
import { and, asc, eq, isNotNull, isNull, lte, notInArray, or, sql } from "drizzle-orm"

import {
	NotarioReceiptSchema,
	NotarioStatusEventSchema,
	type NotarioReceipt,
} from "@repo/contracts"
import {
	documentReviewRequests,
	partnerDocumentHandoffs,
	partnerDocumentStatusEvents,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env, publicAppUrl } from "@/config/env.config"

type Row = typeof partnerDocumentHandoffs.$inferSelect
const terminal = new Set(["notarized", "rejected", "cancelled", "expired"])
export function rmsWebUrl() {
	const url = new URL(env.DMS_NOTARIO_WEB_URL ?? publicAppUrl())
	if (
		url.username ||
		url.password ||
		url.hash ||
		url.search ||
		url.pathname !== "/" ||
		(url.protocol !== "https:" &&
			!(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))
	)
		throw new ServiceUnavailableException(
			"RMS handoff URL is not configured for this Qlegal instance"
		)
	return url.origin
}
export function rmsToken(row: Pick<Row, "id" | "rmsDetails">) {
	if (!row.rmsDetails?.fingerprint) throw new Error("RMS metadata missing")
	return (
		"qlh_" +
		createHmac("sha256", env.BETTER_AUTH_SECRET)
			.update(row.id + row.rmsDetails.fingerprint)
			.digest("base64url")
	)
}
@Injectable()
export class RmsDocumentStatusService {
	async receipt(
		apiKeyId: string,
		submissionId: string,
		organizationId: string
	): Promise<NotarioReceipt> {
		return db.transaction(async (tx) => {
			const [row] = await tx
				.select()
				.from(partnerDocumentHandoffs)
				.where(
					and(
						sql`${partnerDocumentHandoffs.rmsDetails}->>'dmsSubmissionId'=${submissionId}`,
						sql`${partnerDocumentHandoffs.rmsDetails}->>'externalOrganizationId'=${organizationId}`,
						eq(partnerDocumentHandoffs.apiKeyId, apiKeyId),
						isNotNull(partnerDocumentHandoffs.rmsDetails)
					)
				)
				.for("update")
			if (!row?.rmsDetails) throw new NotFoundException("RMS submission not found")
			const [review] = row.reviewRequestId
				? await tx
						.select({ status: documentReviewRequests.status })
						.from(documentReviewRequests)
						.where(eq(documentReviewRequests.id, row.reviewRequestId))
				: []
			let status: NotarioReceipt["status"] = row.notarizedAt
				? "notarized"
				: !row.claimedByUserId
					? "cancelled"
					: review?.status === "rejected" || review?.status === "declined"
						? "rejected"
						: review?.status === "cancelled"
							? "cancelled"
							: !row.reviewRequestId && row.expiresAt.getTime() <= Date.now()
								? "expired"
								: row.reviewRequestId &&
									  ["open", "pending", "approved"].includes(review?.status ?? "")
									? "in_progress"
									: "action_required"
			if (row.rmsStatus && terminal.has(row.rmsStatus))
				status = row.rmsStatus as NotarioReceipt["status"]
			const changed = status !== row.rmsStatus
			const sequence = changed ? row.rmsSequence + 1 : row.rmsSequence
			const m = row.rmsDetails
			const receipt = NotarioReceiptSchema.parse({
				schemaVersion: 1,
				id: row.id,
				dmsDocumentId: row.externalDocumentId,
				dmsSubmissionId: m.dmsSubmissionId,
				dmsVersionId: m.dmsVersionId,
				externalOrganizationId: m.externalOrganizationId,
				externalUserId: m.externalUserId,
				connectionId: m.connectionId,
				nphUserId: m.nphUserId,
				checksumSha256: m.checksumSha256,
				status,
				sequence,
				acceptedAt: row.createdAt.toISOString(),
				expiresAt: row.expiresAt.toISOString(),
				actionUrl:
					status === "action_required"
						? rmsWebUrl() + "/rms-handoff/" + encodeURIComponent(rmsToken(row))
						: null,
			})
			if (changed) {
				await tx
					.update(partnerDocumentHandoffs)
					.set({ rmsStatus: status, rmsSequence: sequence, updatedAt: new Date() })
					.where(eq(partnerDocumentHandoffs.id, row.id))
				const { actionUrl: _url, ...safe } = receipt
				const eventId = randomUUID()
				await tx.insert(partnerDocumentStatusEvents).values({
					id: eventId,
					handoffId: row.id,
					sequence,
					payload: { ...safe, eventId, occurredAt: new Date().toISOString() },
				})
			}
			if (!changed)
				await tx
					.update(partnerDocumentHandoffs)
					.set({ updatedAt: new Date() })
					.where(eq(partnerDocumentHandoffs.id, row.id))
			return receipt
		})
	}
	async process() {
		const rows = await db
			.select({
				id: partnerDocumentHandoffs.id,
				apiKeyId: partnerDocumentHandoffs.apiKeyId,
				details: partnerDocumentHandoffs.rmsDetails,
			})
			.from(partnerDocumentHandoffs)
			.where(
				and(
					isNotNull(partnerDocumentHandoffs.rmsDetails),
					or(
						isNull(partnerDocumentHandoffs.rmsStatus),
						notInArray(partnerDocumentHandoffs.rmsStatus, [
							"notarized",
							"rejected",
							"cancelled",
							"expired",
						])
					)
				)
			)
			.orderBy(asc(partnerDocumentHandoffs.updatedAt))
			.limit(100)
		for (const row of rows) {
			if (!row.details?.dmsSubmissionId || !row.details.externalOrganizationId) continue
			try {
				await this.receipt(
					row.apiKeyId,
					row.details.dmsSubmissionId,
					row.details.externalOrganizationId
				)
			} catch {
				continue
			}
		}
		const target = env.DMS_NOTARIO_STATUS_URL,
			secret = env.DMS_NOTARIO_STATUS_SECRET,
			key = env.DMS_NOTARIO_STATUS_API_KEY
		if (!target || !secret || !key) return
		const url = new URL(target)
		if (
			url.username ||
			url.password ||
			url.search ||
			url.hash ||
			url.pathname !== "/api/v1/integrations/notario/status-events" ||
			(url.protocol !== "https:" &&
				!(
					env.NODE_ENV !== "production" &&
					["localhost", "127.0.0.1"].includes(url.hostname) &&
					url.protocol === "http:"
				))
		)
			return
		const due = await db
			.select()
			.from(partnerDocumentStatusEvents)
			.where(
				and(
					eq(partnerDocumentStatusEvents.status, "pending"),
					lte(partnerDocumentStatusEvents.nextAttemptAt, new Date())
				)
			)
			.orderBy(asc(partnerDocumentStatusEvents.createdAt))
			.limit(15)
		for (const event of due) {
			const parsed = NotarioStatusEventSchema.safeParse(event.payload)
			if (!parsed.success) {
				await db
					.update(partnerDocumentStatusEvents)
					.set({ status: "failed" })
					.where(eq(partnerDocumentStatusEvents.id, event.id))
				continue
			}
			const body = JSON.stringify(parsed.data),
				timestamp = Math.floor(Date.now() / 1000).toString(),
				signature = createHmac("sha256", secret)
					.update(timestamp + ".")
					.update(body)
					.digest("hex")
			let delivered = false,
				delay = Math.min(30 * 60_000, 5_000 * 2 ** event.attempts)
			try {
				const response = await fetch(url, {
					method: "POST",
					headers: {
						Authorization: "Bearer " + key,
						"Content-Type": "application/json",
						"X-Notario-Timestamp": timestamp,
						"X-Notario-Signature": "sha256=" + signature,
					},
					body,
					redirect: "error",
					signal: AbortSignal.timeout(10_000),
				})
				delivered = response.ok
				const retry = response.headers.get("retry-after")
				if (retry) {
					const n = Number(retry)
					delay = Math.min(
						30 * 60_000,
						Math.max(
							delay,
							Number.isFinite(n)
								? n * 1000
								: Number.isFinite(Date.parse(retry))
									? Date.parse(retry) - Date.now()
									: 0
						)
					)
				}
				await response.body?.cancel()
			} catch {}
			await db
				.update(partnerDocumentStatusEvents)
				.set({
					status: delivered ? "delivered" : event.attempts + 1 >= 8 ? "failed" : "pending",
					attempts: event.attempts + 1,
					nextAttemptAt: new Date(Date.now() + delay),
					deliveredAt: delivered ? new Date() : null,
				})
				.where(
					and(
						eq(partnerDocumentStatusEvents.id, event.id),
						eq(partnerDocumentStatusEvents.status, "pending")
					)
				)
		}
	}
}
