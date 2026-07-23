/**
 * Ensure the e2e user can use client site routes: client profile row + T&C accepted.
 *
 * Uses the disposable DB (same as MFA clear) instead of `POST /profile/me/ensure-client`,
 * which currently fails oRPC output validation in CI even after the row is created.
 */
export async function ensureE2eClientReady(options: { email: string }): Promise<void> {
	const databaseUrl = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL
	if (!databaseUrl) {
		if (process.env.CI) {
			throw new Error(
				"[e2e setup] CI requires DATABASE_URL (or E2E_DATABASE_URL) to provision client profile"
			)
		}
		console.warn(
			"[e2e setup] DATABASE_URL unset — skipping client profile / terms provisioning."
		)
		return
	}

	const { default: pg } = await import("pg")
	const client = new pg.Client({ connectionString: databaseUrl })
	await client.connect()
	try {
		const userResult = await client.query<{ id: string; name: string }>(
			`SELECT id, name FROM users WHERE lower(email) = lower($1) LIMIT 1`,
			[options.email]
		)
		const user = userResult.rows[0]
		if (!user) {
			throw new Error(`[e2e setup] No user found for ${options.email}`)
		}

		const parts = user.name.trim().split(/\s+/).filter(Boolean)
		const firstName = parts[0] || "E2E"
		const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "User"

		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name, created_at, updated_at)
			 VALUES ($1, $2, $3, NOW(), NOW())
			 ON CONFLICT (user_id) DO NOTHING`,
			[user.id, firstName, lastName]
		)

		await client.query(
			`UPDATE users
			 SET terms_accepted_at = COALESCE(terms_accepted_at, NOW()),
			     updated_at = NOW()
			 WHERE id = $1`,
			[user.id]
		)
	} finally {
		await client.end()
	}
}
