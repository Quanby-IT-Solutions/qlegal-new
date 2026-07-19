import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common"
import Redis from "ioredis"

/**
 * Optional Redis client. Reads `REDIS_URL` from the process environment so unit
 * tests can import lock/rate-limit helpers without loading `createEnv`.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
	private readonly logger = new Logger(RedisService.name)
	private readonly client: Redis | null

	constructor() {
		const url = process.env.REDIS_URL?.trim()
		if (!url) {
			this.client = null
			this.logger.log(
				"REDIS_URL unset — using process-local fallbacks for rate limit, locks, and Socket.IO"
			)
			return
		}

		this.client = new Redis(url, {
			maxRetriesPerRequest: 2,
			enableReadyCheck: true,
			lazyConnect: false,
		})
		this.client.on("error", err => {
			this.logger.error(`Redis error: ${err.message}`)
		})
		this.client.on("connect", () => {
			this.logger.log(
				"Redis connected — distributed rate limit, cron locks, and Socket.IO adapter enabled"
			)
		})
	}

	get enabled(): boolean {
		return this.client !== null
	}

	getClient(): Redis | null {
		return this.client
	}

	async onModuleDestroy(): Promise<void> {
		if (!this.client) return
		try {
			await this.client.quit()
		} catch {
			this.client.disconnect()
		}
	}
}
