export const BETTER_AUTH_SECRET_MIN_LENGTH = 32

export const BETTER_AUTH_SECRET_HINT = "Generate one with: openssl rand -base64 48"

/**
 * Substrings that flag a copied `.env.example` / documentation placeholder rather than a
 * randomly generated secret. A real `openssl rand -base64 48` value will not contain
 * dictionary words like these.
 */
const AUTH_SECRET_PLACEHOLDER_MARKERS = [
	"your-",
	"placeholder",
	"example",
	"change",
	"todo",
	"secret",
	"default",
	"testing",
	"test-",
	"replace",
	"insecure",
] as const

/** True when `value` is too short or looks like a placeholder rather than a generated secret. */
export function isWeakBetterAuthSecret(value: string): boolean {
	const trimmed = value.trim()
	if (trimmed.length < BETTER_AUTH_SECRET_MIN_LENGTH) return true

	const normalized = trimmed.toLowerCase()
	return AUTH_SECRET_PLACEHOLDER_MARKERS.some(marker => normalized.includes(marker))
}
