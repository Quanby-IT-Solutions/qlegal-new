import type { INestApplication, LoggerService } from "@nestjs/common"
import { IoAdapter } from "@nestjs/platform-socket.io"
import { createAdapter } from "@socket.io/redis-adapter"
import Redis from "ioredis"
import type { ServerOptions } from "socket.io"

/**
 * Socket.IO adapter that broadcasts across Nest instances when REDIS_URL is set.
 */
export class RedisIoAdapter extends IoAdapter {
	private adapterConstructor: ReturnType<typeof createAdapter> | null = null
	private pubClient: Redis | null = null
	private subClient: Redis | null = null

	constructor(
		app: INestApplication,
		private readonly redisUrl: string | undefined,
		private readonly logger: LoggerService
	) {
		super(app)
	}

	async connectToRedis(): Promise<void> {
		const url = this.redisUrl?.trim()
		if (!url) return

		this.pubClient = new Redis(url, { maxRetriesPerRequest: 2 })
		this.subClient = this.pubClient.duplicate()
		this.adapterConstructor = createAdapter(this.pubClient, this.subClient)
		this.logger.log?.("Socket.IO Redis adapter connected")
	}

	createIOServer(port: number, options?: ServerOptions) {
		const server = super.createIOServer(port, options)
		if (this.adapterConstructor) {
			server.adapter(this.adapterConstructor)
		}
		return server
	}

	async close(): Promise<void> {
		await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()])
		this.pubClient = null
		this.subClient = null
		this.adapterConstructor = null
	}
}
