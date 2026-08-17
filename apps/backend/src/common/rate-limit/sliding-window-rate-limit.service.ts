import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { RedisService } from "@/common/redis/redis.service"

export type SlidingWindowRateLimitParams = {
	limit: number
	windowMs: number
	message: string
	/**
	 * Deny (503) instead of silently falling back to per-process memory when Redis
	 * is unreachable. Set for auth-class limits, where a Redis outage must not
	 * multiply the effective limit by replica count exactly when under stress.
	 * Convenience limits should leave this unset and keep the memory fallback.
	 */
	failClosed?: boolean
}

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  return 0
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return 1
`

/**
 * Sliding-window rate limiter. Uses Redis when REDIS_URL is set (shared across
 * replicas); otherwise falls back to an in-process Map (single-instance only).
 */
@Injectable()
export class SlidingWindowRateLimitService {
	private readonly logger = new Logger(SlidingWindowRateLimitService.name)
	private readonly hits = new Map<string, number[]>()
	private redisUnavailableLogged = false

	constructor(private readonly redis: RedisService) {}

	async check(key: string, params: SlidingWindowRateLimitParams): Promise<void> {
		const client = this.redis.getClient()
		if (client) {
			try {
				await this.checkRedis(client, key, params)
				return
			} catch (error) {
				if (error instanceof ORPCError) throw error

				const reason = error instanceof Error ? error.message : String(error)

				if (params.failClosed) {
					this.logger.error(
						`Redis rate limit failed for fail-closed key "${key}"; denying request: ${reason}`
					)
					throw new ORPCError("SERVICE_UNAVAILABLE", {
						message: "Rate limiting is temporarily unavailable. Please try again shortly.",
					})
				}

				if (!this.redisUnavailableLogged) {
					this.redisUnavailableLogged = true
					this.logger.warn(
						`Redis rate limit failed; falling back to in-memory for this process: ${reason}`
					)
				}
			}
		}
		this.checkMemory(key, params)
	}

	private checkMemory(key: string, params: SlidingWindowRateLimitParams): void {
		const { limit, windowMs, message } = params
		const now = Date.now()
		const arr = (this.hits.get(key) ?? []).filter(t => now - t < windowMs)
		if (arr.length >= limit) {
			throw new ORPCError("TOO_MANY_REQUESTS", { message })
		}
		arr.push(now)
		this.hits.set(key, arr)
	}

	private async checkRedis(
		client: NonNullable<ReturnType<RedisService["getClient"]>>,
		key: string,
		params: SlidingWindowRateLimitParams
	): Promise<void> {
		const { limit, windowMs, message } = params
		const now = Date.now()
		const redisKey = `rl:${key}`
		const allowed = await client.eval(
			SLIDING_WINDOW_LUA,
			1,
			redisKey,
			String(now),
			String(windowMs),
			String(limit),
			`${now}:${Math.random().toString(36).slice(2)}`
		)
		if (Number(allowed) !== 1) {
			throw new ORPCError("TOO_MANY_REQUESTS", { message })
		}
	}
}
