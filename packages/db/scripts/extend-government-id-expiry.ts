/**
 * Dev-only: extend the government-ID expiry for specific accounts so the expiry
 * validation stops blocking them (and restore identity if it was already expired).
 *
 * This edits data only — it does NOT weaken the compliance check in code.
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
const DEFAULT_EMAILS = ["mavismontesor@gmail.com", "cmontesor122@gmail.com"]

/** How far into the future to push the government-ID expiry (years). */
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

		const sharedUpdate = {
			governmentIdValidUntil: validUntil,
			governmentIdExpiryNoticeDismissals: [] as string[],
			governmentIdExpiryNoticeSnoozeUntil: null,
			identityLastExpiredAt: null,
			updatedAt: now,
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		if (enp) {
			// If a prior expiry reset the identity, restore it so notarial acts work again.
			const restore =
				enp.identityStatus !== "verified"
					? { identityStatus: "verified" as const, identityVerifiedAt: enp.identityVerifiedAt ?? now }
					: {}
			await db
				.update(enpProfiles)
				.set({ ...sharedUpdate, ...restore })
				.where(eq(enpProfiles.userId, user.id))
			console.log(
				`- ENP  ${email}: government ID valid until ${validUntil.toISOString().slice(0, 10)}` +
					(Object.keys(restore).length ? " (identity restored to verified)" : "")
			)
		}

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, user.id))
			.limit(1)

		if (client) {
			const restore =
				client.identityStatus !== "verified"
					? {
							identityStatus: "verified" as const,
							identityVerifiedAt: client.identityVerifiedAt ?? now,
						}
					: {}
			await db
				.update(clientProfiles)
				.set({ ...sharedUpdate, ...restore })
				.where(eq(clientProfiles.userId, user.id))
			console.log(
				`- Client ${email}: government ID valid until ${validUntil.toISOString().slice(0, 10)}` +
					(Object.keys(restore).length ? " (identity restored to verified)" : "")
			)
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
