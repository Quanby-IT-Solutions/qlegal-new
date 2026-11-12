/**
 * Read-only: report the kyc_bypass (liveness/eKYC bypass) flag for a user.
 *
 * Usage (from repo root):
 *   pnpm -F @repo/db exec tsx scripts/check-kyc-bypass.ts principal1@qlegal.local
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

async function main(): Promise<void> {
	const email = process.argv.filter((a) => a.includes("@")).at(-1)
	if (!email) {
		console.error("Usage: tsx scripts/check-kyc-bypass.ts <email>")
		process.exit(1)
	}
	const db = createDBClient()
	const rows = await db
		.select({
			id: users.id,
			email: users.email,
			kycBypass: users.kycBypass,
		})
		.from(users)
		.where(eq(users.email, email))
	if (rows.length === 0) {
		console.log(`No user found with email ${email}`)
	} else {
		for (const row of rows) console.log(JSON.stringify(row, null, 2))
	}
	process.exit(0)
}

void main()
