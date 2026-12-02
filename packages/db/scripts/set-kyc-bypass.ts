/**
 * Dev-only: set the kyc_bypass (liveness/eKYC bypass) flag for a user.
 *
 * Usage (from repo root):
 *   pnpm -F @repo/db exec tsx scripts/set-kyc-bypass.ts principal1@qlegal.local true
 *
 * Loads env from apps/backend/.env when present.
 */
import { resolve } from "node:path"
import { config } from "dotenv"
import { eq } from "drizzle-orm"

import { createDBClient } from "../src/client.js"
import { users } from "../src/schema.js"

config({ path: resolve(process.cwd(), "apps/backend/.env") })
config({ path: resolve(process.cwd(), ".env") })
config()

function assertDevOnly(): void {
	const nodeEnv = process.env.NODE_ENV?.trim()
	if (nodeEnv === "production" && process.env.ALLOW_DEV_KYC_BYPASS !== "true") {
		console.error(
			"Refusing to run in production. Set ALLOW_DEV_KYC_BYPASS=true only on a local/staging DB you control."
		)
		process.exit(1)
	}
}

async function main(): Promise<void> {
	assertDevOnly()
	const args = process.argv.slice(2).filter((a) => a !== "--")
	const email = args.find((a) => a.includes("@"))
	const value = args.find((a) => a === "true" || a === "false")
	if (!email || !value) {
		console.error("Usage: tsx scripts/set-kyc-bypass.ts <email> <true|false>")
		process.exit(1)
	}
	const db = createDBClient()
	const rows = await db
		.update(users)
		.set({ kycBypass: value === "true" })
		.where(eq(users.email, email))
		.returning({ id: users.id, email: users.email, kycBypass: users.kycBypass })
	if (rows.length === 0) {
		console.error(`No user found with email ${email}`)
		process.exit(1)
	}
	for (const row of rows) console.log(JSON.stringify(row, null, 2))
	process.exit(0)
}

void main()
