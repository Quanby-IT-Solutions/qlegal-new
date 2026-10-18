import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { AppointmentsService } from "./appointments.service"

/**
 * Keeps live meetings inside their booking, every minute:
 *
 * - A meeting whose booked time is up (`session_rooms.meeting_ends_at`) is ended. Both parties
 *   saw the countdown and the 5- and 1-minute warnings; signed documents are kept.
 * - A meeting where one party has not joined within the no-show grace period after it started
 *   is cancelled as that party's no-show, with the same fee and refund as the manual button.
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

	@Cron(CronExpression.EVERY_MINUTE)
	async enforceSessionLimits(): Promise<void> {
		await this.locks.withLock("cron:appointments-session-limits", 55_000, async () => {
			const handled = new Set<string>()
			await this.forEach(
				"no-show (client)",
				handled,
				() => this.appointments.listEligibleClientNoShowAppointmentIds(),
				id => this.appointments.applyClientNoShowIfEligible(id)
			)
			await this.forEach(
				"no-show (notary)",
				handled,
				() => this.appointments.listEligibleEnpNoShowAppointmentIds(),
				id => this.appointments.applyEnpNoShowIfEligible(id)
			)
			await this.forEach(
				"time limit",
				handled,
				() => this.appointments.listMeetingsPastTimeLimit(),
				id => this.appointments.endMeetingAtTimeLimit(id)
			)
		})
	}

	private async forEach(
		label: string,
		handled: Set<string>,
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
			if (handled.has(id)) continue
			handled.add(id)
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
