/**
 * Dev-only: stop identity/ID expiry from blocking specific test accounts.
 *
 * There are two independent expiry clocks; this resets BOTH for the targeted accounts:
 *   1. Government-ID expiry  -> `government_id_valid_until` pushed +N years.
 *   2. KYC re-verification window (`KYC_VERIFICATION_VALIDITY_DAYS`, default 14 days)
 *      -> `identity_verified_at` set to a FUTURE date so its age never exceeds the
 *         window, keeping `identity_status = 'verified'`.
 *
 * This edits data only — it does NOT weaken the compliance check in code, and it
 * only touches the accounts you name (allowlist or CLI args).
 *
 * Usage (from repo root):
 *   pnpm -F @repo/db db:extend-gov-id
 *   pnpm -F @repo/db db:extend-gov-id -- someone@example.com another@example.com
 *
 * With no email args it targets the built-in allowlist below.
 * Loads env from apps/backend/.env when present.
 */
import { config } from "dotenv"
import { resolve } from "node:path"

config({ path: resolve(process.cwd(), "apps/backend/.env") })
config({ path: resolve(process.cwd(), ".env") })
config()

import { eq } from "drizzle-orm"

import { createDBClient } from "../src/client.js"
import { clientProfiles, enpProfiles, users } from "../src/schema.js"

/** Default accounts to unblock when no emails are passed on the CLI. */
const DEFAULT_EMAILS = [
	"mavismontesor@gmail.com",
	"cmontesor122@gmail.com",
	"07101471@dwc-legazpi.edu",
]

/** How far into the future to push the expiry dates (years). */
const EXTENSION_YEARS = 5

function assertDevOnly(): void {
	const nodeEnv = process.env.NODE_ENV?.trim()
	if (nodeEnv === "production" && process.env.ALLOW_DEV_ENP_BYPASS !== "true") {
		console.error(
			"Refusing to run in production. Set ALLOW_DEV_ENP_BYPASS=true only on a local/staging DB you control."
		)
		process.exit(1)
	}
}

async function main(): Promise<void> {
	assertDevOnly()

	const emailArgs = process.argv
		.slice(2)
		.filter(arg => arg !== "--" && !arg.startsWith("-"))
		.map(arg => arg.trim().toLowerCase())
		.filter(Boolean)

	const emails = emailArgs.length > 0 ? emailArgs : DEFAULT_EMAILS

	const db = createDBClient()

	const now = new Date()
	const validUntil = new Date(now)
	validUntil.setUTCFullYear(validUntil.getUTCFullYear() + EXTENSION_YEARS)

	for (const email of emails) {
		const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
		if (!user || user.deletedAt) {
			console.warn(`- Skipped ${email}: no active user found`)
			continue
		}

		// Reset both expiry clocks: government-ID date AND the KYC re-verification
		// window (future identity_verified_at keeps its age under the validity window).
		const profileUpdate = {
			identityStatus: "verified" as const,
			identityVerifiedAt: validUntil,
			identityLastExpiredAt: null,
			governmentIdValidUntil: validUntil,
			governmentIdExpiryNoticeDismissals: [] as string[],
			governmentIdExpiryNoticeSnoozeUntil: null,
			updatedAt: now,
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		if (enp) {
			await db.update(enpProfiles).set(profileUpdate).where(eq(enpProfiles.userId, user.id))
			console.log(`- ENP    ${email}: identity verified, both expiries pushed to ${validUntil.toISOString().slice(0, 10)}`)
		}

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, user.id))
			.limit(1)

		if (client) {
			await db.update(clientProfiles).set(profileUpdate).where(eq(clientProfiles.userId, user.id))
			console.log(`- Client ${email}: identity verified, both expiries pushed to ${validUntil.toISOString().slice(0, 10)}`)
		}

		if (!enp && !client) {
			console.warn(`- Skipped ${email}: user has no ENP or client profile`)
		}
	}

	console.log("")
	console.log("Done. Affected users should hard-refresh (or sign out/in) to pick up the change.")
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
