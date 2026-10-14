import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { AppointmentsService } from "./appointments.service"
import {
	ABANDONED_SESSION_BATCH_LIMIT,
	ABANDONED_SESSION_MAX_PAGES,
	type AbandonedSessionCandidate,
	type AbandonedSessionCursor,
} from "./lib/abandoned-session"

/**
 * PAL-127: ends `in_session` appointments nobody is in, one hour after their scheduled end.
 *
 * Nothing else moves an appointment out of `in_session` unless someone presses End, so a client
 * who walked away stayed offered "Join now" indefinitely. Guarded by a distributed lock (same
 * as the other crons) so two instances do not both sweep.
 *
 * Presence: LiveKit's room list is the authority. If LiveKit is unreachable the session is LEFT
 * ALONE and the failure logged: an outage must never read as "nobody is connected". Only when
 * LiveKit is not configured at all (local/dev) does it fall back to the webhook-fed
 * `livekit_participant_sessions.open` rows.
 */
@Injectable()
export class AppointmentsAbandonedSessionsCron {
	private readonly log = new Logger(AppointmentsAbandonedSessionsCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly appointments: AppointmentsService,
		private readonly livekit: LiveKitTokenService
	) {}

	@Cron(CronExpression.EVERY_5_MINUTES)
	async endAbandonedSessions(): Promise<void> {
		// TTL just under the 5 minute period; a crashed run frees the lock by expiry.
		await this.locks.withLock("cron:appointments-abandoned-sessions", 270_000, async () => {
			try {
				await this.sweep()
			} catch (error) {
				this.log.error("abandoned session sweep failed", error as Error)
			}
		})
	}

	async sweep(now = new Date()): Promise<{ ended: number; kept: number; failed: number }> {
		let ended = 0
		let kept = 0
		let failed = 0
		let examined = 0

		// Walk every page, not only the oldest one: a session kept (someone connected) or left
		// unchanged (presence unreadable) stays `in_session`, so a single oldest-first page would
		// keep re-reading the same rows and never reach newer abandoned sessions.
		let after: AbandonedSessionCursor | null = null
		for (let page = 0; page < ABANDONED_SESSION_MAX_PAGES; page += 1) {
			const { candidates, next } = await this.appointments.listAbandonedSessionCandidates(
				now,
				ABANDONED_SESSION_BATCH_LIMIT,
				after
			)
			examined += candidates.length
			for (const candidate of candidates) {
				try {
					if (await this.someoneConnected(candidate)) {
						kept += 1
						continue
					}
					const result = await this.appointments.endAbandonedSession(candidate.appointmentId, now)
					if (result.status === "ended") ended += 1
					else kept += 1
				} catch (error) {
					// Fail safe: an unreadable presence or a failed end leaves the session as it was.
					failed += 1
					this.log.error(
						`abandoned session ${candidate.appointmentId} left unchanged: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				}
			}
			if (!next) break
			after = next
		}

		if (examined > 0) {
			this.log.log(
				JSON.stringify({
					event: "abandoned_session_sweep",
					examined,
					ended,
					kept,
					failed,
				})
			)
		}
		return { ended, kept, failed }
	}

	/** Throws when presence cannot be established; the caller treats that as "do not end". */
	private async someoneConnected(candidate: AbandonedSessionCandidate): Promise<boolean> {
		if (!this.livekit.canQueryRoomPresence()) {
			return candidate.openParticipantSessions > 0
		}
		for (const roomName of candidate.liveRoomNames) {
			if ((await this.livekit.countRoomParticipants(roomName)) > 0) return true
		}
		return false
	}
}
