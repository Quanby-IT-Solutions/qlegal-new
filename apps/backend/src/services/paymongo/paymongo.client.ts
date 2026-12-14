import { env } from "@/config/env.config"

const DEFAULT_API_URL = "https://api.paymongo.com"

export function paymongoConfigured(): boolean {
	return Boolean(env.PAYMONGO_SECRET_KEY?.trim())
}

/** Whether the configured secret key is live, test, some other value, or missing. Never returns the key. */
export function paymongoSecretKeyMode(): "live" | "test" | "other" | "missing" {
	const key = env.PAYMONGO_SECRET_KEY?.trim()
	if (!key) return "missing"
	if (key.startsWith("sk_live")) return "live"
	if (key.startsWith("sk_test")) return "test"
	return "other"
}

export function paymongoWebhookConfigured(): boolean {
	return Boolean(env.PAYMONGO_WEBHOOK_SECRET?.trim())
}

export function paymongoApiBaseUrl(): string {
	const raw = env.PAYMONGO_API_URL?.trim() || DEFAULT_API_URL
	return raw.replace(/\/$/, "")
}

export function paymongoSecretKey(): string {
	const key = env.PAYMONGO_SECRET_KEY?.trim()
	if (!key) throw new Error("PAYMONGO_SECRET_KEY is not configured")
	return key
}

export function paymongoWebhookSecret(): string {
	const secret = env.PAYMONGO_WEBHOOK_SECRET?.trim()
	if (!secret) throw new Error("PAYMONGO_WEBHOOK_SECRET is not configured")
	return secret
}

/** Basic auth: secret key as username, empty password. */
export function paymongoAuthorizationHeader(): string {
	return `Basic ${Buffer.from(`${paymongoSecretKey()}:`, "utf8").toString("base64")}`
}

export const PAYMONGO_REQUEST_TIMEOUT_MS = 20_000
