import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, gte, sql } from "drizzle-orm"

import { CUSTOMER_SERVICE_REVIEW_URL } from "@repo/contracts"
import { appointments, enpProfiles, sessionRooms, userWorkspacePresence } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Outputs } from "@/config/contract-types"
import { env } from "@/config/env.config"
import { hasS3Credentials } from "@/modules/v1/files/file-storage.adapter"

type HomeDemoVideoDto = V1Outputs["home"]["getDemoVideo"]
type LiveFacilityAnalyticsDto = V1Outputs["home"]["getLiveAnalytics"]

const ONLINE_TTL_MS = 3 * 60 * 1000
const AVERAGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
/**
 * Sessions longer than this are treated as abandoned (left open, ended much later)
 * and left out of the "average time to notarize" figure. On production (Dec 19, 2026)
 * the 30-day median was ~11 min and p95 ~53 min; the 8 sessions over 2 h ran 2 h to
 * 10 days and pushed the raw mean from ~15 min to ~59 min.
 */
export const AVERAGE_MAX_NOTARIZATION_SECONDS = 2 * 60 * 60

@Injectable()
export class HomeService {
	private readonly log = new Logger(HomeService.name)

	/**
	 * Returns the backend stream URL for the landing-page demo MP4.
	 * The stream handler reads the private S3 object with server credentials.
	 */
	async getDemoVideo(): Promise<HomeDemoVideoDto> {
		if (!hasS3Credentials(env) || !env.S3_BUCKET_NAME?.trim()) {
			throw new ORPCError("NOT_FOUND", {
				message: "Home demo video is not available (S3 is not configured)",
			})
		}

		try {
			const base = (
				env.INTERNAL_API_BASE_URL?.trim() || `http://127.0.0.1:${env.PORT}/api`
			).replace(/\/$/, "")
			return {
				url: `${base}/v1/home/demo-video/stream`,
				expiresInSeconds: 60 * 60,
			}
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			this.log.warn(`Failed to resolve home demo video URL: ${message}`)
			throw new ServiceUnavailableException("Could not resolve home demo video")
		}
	}

	/** Aggregate facility snapshot. Safe to call without a session. */
	async getLiveAnalytics(): Promise<LiveFacilityAnalyticsDto> {
		const now = new Date()
		const onlineSince = new Date(now.getTime() - ONLINE_TTL_MS)
		const averageSince = new Date(now.getTime() - AVERAGE_WINDOW_MS)

		const [lawyersOnline, enpsOnline, consultationsOngoing, notarizationsOngoing, average] =
			await Promise.all([
				this.countOnlineEnps(onlineSince, "consultation"),
				this.countOnlineEnps(onlineSince, "notarization"),
				this.countOngoing("consultation"),
				this.countOngoing("notarization"),
				this.averageNotarizationSeconds(averageSince),
			])

		return {
			generatedAt: now.toISOString(),
			averageNotarizationSeconds: average.seconds,
			averageSampleSize: average.sampleSize,
			lawyersOnline,
			enpsOnline,
			consultationsOngoing,
			notarizationsOngoing,
			reviewUrl: CUSTOMER_SERVICE_REVIEW_URL,
		}
	}

	private async countOnlineEnps(
		onlineSince: Date,
		service: "consultation" | "notarization"
	): Promise<number> {
		const offersService =
			service === "consultation"
				? sql`${enpProfiles.servicesProvided} @> '["consultation"]'::jsonb`
				: sql`(
						${enpProfiles.servicesProvided} @> '["notarization"]'::jsonb
						OR jsonb_array_length(${enpProfiles.servicesProvided}) = 0
					)`
		const [row] = await db
			.select({
				total: sql<number>`count(distinct ${userWorkspacePresence.userId})::int`,
			})
			.from(userWorkspacePresence)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, userWorkspacePresence.userId))
			.where(and(gte(userWorkspacePresence.lastSeenAt, onlineSince), offersService))
		return Number(row?.total ?? 0)
	}

	private async countOngoing(purpose: "consultation" | "notarization"): Promise<number> {
		const [row] = await db
			.select({ total: sql<number>`count(*)::int` })
			.from(appointments)
			.where(
				and(
					eq(appointments.status, "in_session"),
					eq(appointments.appointmentPurpose, purpose),
					sql`${appointments.kind} <> 'commission_hearing'`
				)
			)
		return Number(row?.total ?? 0)
	}

	private async averageNotarizationSeconds(
		since: Date
	): Promise<{ seconds: number | null; sampleSize: number }> {
		const [row] = await db
			.select({
				seconds: sql<
					number | null
				>`avg(extract(epoch from (${sessionRooms.endedAt} - ${sessionRooms.startedAt})))`,
				sampleSize: sql<number>`count(*)::int`,
			})
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(
				and(
					eq(appointments.appointmentPurpose, "notarization"),
					eq(appointments.status, "ended"),
					gte(sessionRooms.endedAt, since),
					sql`${sessionRooms.endedAt} > ${sessionRooms.startedAt}`,
					sql`extract(epoch from (${sessionRooms.endedAt} - ${sessionRooms.startedAt})) <= ${AVERAGE_MAX_NOTARIZATION_SECONDS}`
				)
			)
		if (!row) return { seconds: null, sampleSize: 0 }
		const sampleSize = Number(row.sampleSize ?? 0)
		if (sampleSize === 0 || row.seconds === null || row.seconds === undefined) return { seconds: null, sampleSize: 0 }
		return { seconds: Math.max(0, Math.round(Number(row.seconds))), sampleSize }
	}
}
