import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

const WINDOW_MS = 60 * 60 * 1000
const MAX_REQUESTS = 60

@Injectable()
export class ContractAiRateLimitService {
	private readonly hits = new Map<string, number[]>()

	check(userId: string): void {
		const now = Date.now()
		const arr = (this.hits.get(userId) ?? []).filter(t => now - t < WINDOW_MS)
		if (arr.length >= MAX_REQUESTS) {
			throw new ORPCError("TOO_MANY_REQUESTS", {
				message: "Contract AI rate limit exceeded. Try again later.",
			})
		}
		arr.push(now)
		this.hits.set(userId, arr)
	}
}
