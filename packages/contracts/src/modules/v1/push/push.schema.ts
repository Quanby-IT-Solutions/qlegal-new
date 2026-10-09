import { z } from "zod"

/**
 * Push notification device registration (BEN-2, FR-NOT-01, INT-08).
 *
 * The full rationale lives in `docs/integrations/not-1-push-contract.md`. Two constraints
 * there are load-bearing and are expressed here as types rather than as prose:
 * payloads are **data-only**, and `route` is a **registry name**, never a path.
 */

export const PushPlatformEnum = z.enum(["ios", "android"])

/** The four categories the app publishes. A payload outside them cannot be switched off. */
export const PushCategoryEnum = z.enum(["session", "document", "invitation", "account"])

export const RegisterPushDeviceSchema = z.object({
	/** The app's stable per-installation id. The upsert key — one row per device. */
	deviceId: z.string().min(1).max(128),
	platform: PushPlatformEnum,
	/** The FCM or APNs token. Rotates, and is replaced in place rather than appended. */
	token: z.string().min(1).max(4096),
})

export const DeregisterPushDeviceSchema = z.object({
	deviceId: z.string().min(1).max(128),
})

/**
 * Deliberately says nothing about whether a row already existed.
 *
 * De-registration is idempotent: a token already retired is a success, not a 404. Reporting
 * "not found" would make a second sign-out attempt look like a failure, and the app treats
 * the call as best-effort precisely because the local drawer is cleared either way.
 */
export const PushDeviceAckSchema = z.object({ ok: z.literal(true) })

/**
 * What is actually sent to a device.
 *
 * **No `notification` block, and there must never be one.** FCM and APNs render one
 * themselves — with the sender's text, on the lock screen of a phone lying on a table —
 * before the app is consulted. FR-NOT-06 forbids sensitive document content there, and the
 * app cannot redact text it never sees.
 */
export const PushPayloadSchema = z.object({
	/** Stable; the app de-duplicates on it across push and the in-app list. */
	id: z.string().min(1),
	category: PushCategoryEnum,
	title: z.string().min(1),
	body: z.string(),
	sentAt: z.string().datetime(),
	/**
	 * A NAV-1 registry route **name**, never a URL or a path.
	 *
	 * A path arriving over the network is a path an attacker chooses. The app looks the
	 * name up in its published registry; anything unpublished resolves to nothing and the
	 * tap opens the notification centre instead.
	 */
	route: z
		.string()
		.min(1)
		.max(64)
		.regex(/^[a-z][a-z0-9_]*$/, "route must be a registry name, not a path or URL")
		.optional(),
})

export type PushPayload = z.infer<typeof PushPayloadSchema>
export type RegisterPushDevice = z.infer<typeof RegisterPushDeviceSchema>
export type DeregisterPushDevice = z.infer<typeof DeregisterPushDeviceSchema>
