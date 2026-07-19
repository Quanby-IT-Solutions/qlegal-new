import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"

import { RedisService } from "@/common/redis/redis.service"

/**
 * Distributed mutual exclusion for cron jobs and other single-runner work.
 * Uses Redis SET NX EX when REDIS_URL is set; otherwise a process-local lock
 * (safe for single-instance only).
 */
@Injectable()
export class DistributedLockService {
	private readonly logger = new Logger(DistributedLockService.name)
	private readonly localLocks = new Map<string, string>()

	constructor(private readonly redis: RedisService) {}

	/**
	 * Try to acquire `name` for up to `ttlMs`. Returns a token if acquired, else null.
	 */
	async tryAcquire(name: string, ttlMs: number): Promise<string | null> {
		const token = randomUUID()
		const client = this.redis.getClient()
		if (client) {
			const result = await client.set(`lock:${name}`, token, "PX", ttlMs, "NX")
			return result === "OK" ? token : null
		}

		if (this.localLocks.has(name)) return null
		this.localLocks.set(name, token)
		setTimeout(() => {
			if (this.localLocks.get(name) === token) this.localLocks.delete(name)
		}, ttlMs).unref?.()
		return token
	}

	async release(name: string, token: string): Promise<void> {
		const client = this.redis.getClient()
		if (client) {
			const script = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`
			await client.eval(script, 1, `lock:${name}`, token)
			return
		}
		if (this.localLocks.get(name) === token) this.localLocks.delete(name)
	}

	/**
	 * Run `fn` only if the lock is acquired. Skips quietly when another owner holds it.
	 */
	async withLock<T>(name: string, ttlMs: number, fn: () => Promise<T>): Promise<T | undefined> {
		const token = await this.tryAcquire(name, ttlMs)
		if (!token) {
			this.logger.debug(`Skipped ${name}; lock held elsewhere`)
			return undefined
		}
		try {
			return await fn()
		} finally {
			await this.release(name, token)
		}
	}
}
