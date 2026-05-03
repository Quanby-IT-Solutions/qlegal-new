import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"
import { sql } from "drizzle-orm"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

/** Persists `appointments.can_start` periodically (see appointments service for the same window rule). */
@Injectable()
export class AppointmentsCanStartCron {
	private readonly log = new Logger(AppointmentsCanStartCron.name)

	@Cron(CronExpression.EVERY_MINUTE)
	async refreshCanStart(): Promise<void> {
		const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES
		try {
			await db.execute(sql`
				UPDATE appointments
				SET
					can_start = (
						status = 'confirmed'
						AND NOW() >= scheduled_at - (interval '1 minute' * ${lead})
						AND NOW() < scheduled_at + (duration_minutes * interval '1 minute')
					),
					updated_at = NOW()
				WHERE status = 'confirmed' OR can_start = true
			`)
		} catch (error) {
			this.log.error("appointments can_start refresh failed", error as Error)
		}
	}
}
