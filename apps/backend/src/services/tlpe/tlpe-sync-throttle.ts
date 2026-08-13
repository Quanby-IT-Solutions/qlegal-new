const DEFAULT_COOLDOWN_MS = 20_000
const RATE_LIMIT_COOLDOWN_MS = 60_000

/** Per payment-intent cooldown so list + status polls do not hammer TLPE /sync. */
export class TlpeSyncThrottle {
	private readonly nextAllowedAt = new Map<string, number>()

	canSync(intentId: string): boolean {
		return Date.now() >= (this.nextAllowedAt.get(intentId) ?? 0)
	}

	recordAttempt(
		intentId: string,
		error?: unknown,
		opts?: { cooldownMs?: number }
	): void {
		const message = error instanceof Error ? error.message : String(error ?? "")
		const delay =
			opts?.cooldownMs ??
			(message.includes("429") ? RATE_LIMIT_COOLDOWN_MS : DEFAULT_COOLDOWN_MS)
		this.nextAllowedAt.set(intentId, Date.now() + delay)
	}

	clear(intentId: string): void {
		this.nextAllowedAt.delete(intentId)
	}
}

export const tlpeSyncThrottle = new TlpeSyncThrottle()
