import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { AppointmentsService } from "./appointments.service"

/**
 * Keeps live meetings inside their booking, every minute:
 *
 * - A meeting whose booked time is up (`session_rooms.meeting_ends_at`) may be ended. Both parties
 *   saw the countdown and the 5- and 1-minute warnings. Consultations always auto-end.
 *   Notarization meetings auto-end only after notarization is complete (docs + ENB + sealed PDFs);
 *   unfinished notarizations stay open so the ENP can extend or finish signing.
 *   Rooms paused because the ENP left mid-session are skipped (timer frozen until rejoin).
 *
 * A client or ENP no-show is not cancelled here. The meeting stays open until that party
 * cancels it from the session.
 *
 * Each appointment is handled on its own so one failure never stops the rest. Guarded by a
 * distributed lock when Redis is configured (multi-instance safe).
 */
@Injectable()
export class AppointmentsSessionLimitsCron {
	private readonly log = new Logger(AppointmentsSessionLimitsCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly appointments: AppointmentsService
	) {}

	@Cron(CronExpression.EVERY_MINUTE, { name: "appointments-session-limits" })
	async enforceSessionLimits(): Promise<void> {
		await this.locks.withLock("cron:appointments-session-limits", 55_000, async () => {
			await this.forEach(
				"time limit",
				() => this.appointments.listMeetingsPastTimeLimit(),
				id => this.appointments.endMeetingAtTimeLimit(id)
			)
		})
	}

	/**
	 * Finished REN sessions whose notary left LiveKit two minutes ago. A notary who is still
	 * connected, or who rejoins inside that window, is not listed.
	 */
	@Cron("*/30 * * * * *", { name: "appointments-end-ren-after-enp-left" })
	async endNotarizedRenAfterEnpLeft(): Promise<void> {
		await this.locks.withLock("cron:ren-notarized-enp-left", 25_000, async () => {
			await this.forEach(
				"notarized REN after ENP left",
				() => this.appointments.listRenSessionsReadyToEndAfterEnpLeft(),
				id => this.appointments.endRenSessionAfterNotaryLeft(id)
			)
		})
	}

	private async forEach(
		label: string,
		list: () => Promise<string[]>,
		apply: (appointmentId: string) => Promise<unknown>
	): Promise<void> {
		let ids: string[]
		try {
			ids = await list()
		} catch (error) {
			this.log.error(`Listing meetings for ${label} failed`, error as Error)
			return
		}
		for (const id of ids) {
			try {
				await apply(id)
			} catch (error) {
				this.log.warn(
					`Applying ${label} to ${id} failed: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}
	}
}
