import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { RedisService } from "@/common/redis/redis.service"
import { env } from "@/config/env.config"

type Tier = {
	name: string
	limit: number
	windowMs: number
	message: string
}

const CHATBOT_RATE_LIMIT_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local entry = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
if redis.call('ZCARD', key) >= limit then
  return 0
end
redis.call('ZADD', key, now, entry)
redis.call('PEXPIRE', key, window)
return 1
`

/**
 * Dedicated public-facing rate limiter for the site chatbot (burst + daily
 * tiers, keyed by client IP). Standalone sliding-window implementation —
 * intentionally not sharing code with any other feature's rate limiter.
 */
@Injectable()
export class ChatbotRateLimitService {
	private readonly logger = new Logger(ChatbotRateLimitService.name)
	private readonly memoryHits = new Map<string, number[]>()
	private redisUnavailableLogged = false

	constructor(private readonly redis: RedisService) {}

	async check(clientIp: string, sessionId?: string): Promise<void> {
		const tiers: { key: string; tier: Tier }[] = [
			{
				key: `chatbot:burst:${clientIp}`,
				tier: {
					name: "burst",
					limit: env.CHATBOT_RATE_LIMIT_BURST_MAX,
					windowMs: env.CHATBOT_RATE_LIMIT_BURST_WINDOW_MS,
					message: "You're sending messages too quickly. Please wait a moment and try again.",
				},
			},
			{
				key: `chatbot:per-minute-ip:${clientIp}`,
				tier: {
					name: "per-minute-ip",
					limit: env.CHATBOT_RATE_LIMIT_PER_MINUTE_MAX,
					windowMs: env.CHATBOT_RATE_LIMIT_PER_MINUTE_WINDOW_MS,
					message: "You're sending messages too quickly. Please wait a moment and try again.",
				},
			},
			{
				key: `chatbot:daily:${clientIp}`,
				tier: {
					name: "daily",
					limit: env.CHATBOT_RATE_LIMIT_DAILY_MAX,
					windowMs: env.CHATBOT_RATE_LIMIT_DAILY_WINDOW_MS,
					message: "You've reached today's question limit. Please try again tomorrow.",
				},
			},
		]

		// Session tier is only checked when the client sends a session id — it's a UX-fairness
		// tier (keeps one chatty visitor from exhausting a shared office IP's quota), not the
		// primary abuse control, since a client can freely mint a new session id.
		if (sessionId) {
			tiers.push({
				key: `chatbot:per-minute-session:${sessionId}`,
				tier: {
					name: "per-minute-session",
					limit: env.CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_MAX,
					windowMs: env.CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_WINDOW_MS,
					message: "You're sending messages too quickly. Please wait a moment and try again.",
				},
			})
		}

		for (const { key, tier } of tiers) {
			await this.checkTier(key, tier)
		}
	}

	private async checkTier(key: string, tier: Tier): Promise<void> {
		const client = this.redis.getClient()
		if (client) {
			try {
				await this.checkTierRedis(client, key, tier)
				return
			} catch (error) {
				if (error instanceof ORPCError) throw error
				if (!this.redisUnavailableLogged) {
					this.redisUnavailableLogged = true
					this.logger.warn(
						`Redis rate limit failed; falling back to in-memory for this process: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				}
			}
		}
		this.checkTierMemory(key, tier)
	}

	private async checkTierRedis(
		client: NonNullable<ReturnType<RedisService["getClient"]>>,
		key: string,
		tier: Tier
	): Promise<void> {
		const now = Date.now()
		const allowed = await client.eval(
			CHATBOT_RATE_LIMIT_SCRIPT,
			1,
			`rl:${key}`,
			String(now),
			String(tier.windowMs),
			String(tier.limit),
			`${now}:${Math.random().toString(36).slice(2)}`
		)
		if (Number(allowed) !== 1) {
			throw new ORPCError("TOO_MANY_REQUESTS", { message: tier.message })
		}
	}

	private checkTierMemory(key: string, tier: Tier): void {
		const now = Date.now()
		const hits = (this.memoryHits.get(key) ?? []).filter(t => now - t < tier.windowMs)
		if (hits.length >= tier.limit) {
			throw new ORPCError("TOO_MANY_REQUESTS", { message: tier.message })
		}
		hits.push(now)
		this.memoryHits.set(key, hits)
	}
}
