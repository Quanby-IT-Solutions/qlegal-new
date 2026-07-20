/**
 * After Better Auth email sign-in, sessions are marked MFA-required.
 * CI/local Playwright authenticated flows clear that flag via the disposable DB
 * so dashboard/API tests can run without an email OTP provider.
 */
export async function clearSessionMfaForEmail(email: string): Promise<void> {
	const databaseUrl = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL
	if (!databaseUrl) {
		if (process.env.CI) {
			throw new Error(
				"[e2e setup] CI requires DATABASE_URL (or E2E_DATABASE_URL) to clear MFA after sign-in"
			)
		}
		console.warn(
			"[e2e setup] DATABASE_URL unset — skipping MFA clear. Authenticated API tests may fail."
		)
		return
	}

	const { default: pg } = await import("pg")
	const client = new pg.Client({ connectionString: databaseUrl })
	await client.connect()
	try {
		const result = await client.query(
			`UPDATE sessions AS s
			 SET mfa_verified_at = NOW(), updated_at = NOW()
			 FROM users AS u
			 WHERE s.user_id = u.id
			   AND lower(u.email) = lower($1)
			   AND s.mfa_required_at IS NOT NULL
			   AND s.mfa_verified_at IS NULL`,
			[email]
		)
		if ((result.rowCount ?? 0) === 0) {
			console.warn(`[e2e setup] No MFA-pending sessions updated for ${email}`)
		}
	} finally {
		await client.end()
	}
}
