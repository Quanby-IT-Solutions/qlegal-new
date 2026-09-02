import { Injectable, Logger } from "@nestjs/common"
import { sql } from "drizzle-orm"

import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { env } from "@/config/env.config"

type LivenessCheck = V1Outputs["health"]["live"]
type ReadinessCheck = V1Outputs["health"]["ready"]
type DetailedHealthCheck = V1Outputs["health"]["detailed"]

@Injectable()
export class HealthService {
	private readonly logger = new Logger(HealthService.name)

	liveness(): LivenessCheck {
		return {
			status: "ok",
			timestamp: new Date().toISOString(),
		}
	}

	async readiness(): Promise<ReadinessCheck> {
		const base = this.liveness()
		const database = await this.checkDatabase()
		const status = database.status === "up" ? "ok" : "error"

		return {
			...base,
			status,
			checks: {
				database,
			},
		}
	}

	/** Compatibility public alias for liveness. */
	check(): LivenessCheck {
		return this.liveness()
	}

	async detailed(): Promise<DetailedHealthCheck> {
		const readiness = await this.readiness()
		return {
			...readiness,
			uptime: Number(process.uptime().toFixed(3)),
			version: process.env.npm_package_version ?? "0.0.0",
			environment: env.NODE_ENV,
		}
	}

	private async checkDatabase(): Promise<ReadinessCheck["checks"]["database"]> {
		try {
			await db.execute(sql`select 1`)
			return { status: "up" }
		} catch (error: unknown) {
			const detail = error instanceof Error ? error.message : "database check failed"
			this.logger.error(`Readiness database check failed: ${detail}`)
			return {
				status: "down",
				message: "database unavailable",
			}
		}
	}
}
