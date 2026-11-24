#!/usr/bin/env node
/**
 * Read-only: runs SC POST /public-use/cs for every ENP profile that has an NPN + roll number,
 * so we know which ENPs can sync to the configured SC environment. Creates nothing at SC.
 *
 * Usage (from apps/backend): node scripts/sc-check-enp-commissions.mjs [--env=staging]
 */
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import pg from "pg"

const __dirname = dirname(fileURLToPath(import.meta.url))
const envName = process.argv.find(a => a.startsWith("--env="))?.slice("--env=".length)
config({ path: resolve(__dirname, "../.env") })
if (envName) {
	const overlayPath = resolve(__dirname, `../.env.sc-${envName}.local`)
	if (!existsSync(overlayPath)) throw new Error(`Missing ${overlayPath}`)
	config({ path: overlayPath, override: true })
}

function reqEnv(name) {
	const v = process.env[name]?.trim()
	if (!v) throw new Error(`Missing ${name}`)
	return v
}

function withPrefix(value, prefix) {
	const v = value.trim()
	return v.toUpperCase().startsWith(prefix) ? v : `${prefix}${v}`
}

async function getIdToken() {
	const res = await fetch(reqEnv("SUPREME_COURT_AUTH_URL"), {
		method: "POST",
		headers: {
			"Content-Type": "application/x-amz-json-1.1",
			"X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
		},
		body: JSON.stringify({
			AuthFlow: "USER_PASSWORD_AUTH",
			ClientId: reqEnv("SUPREME_COURT_CLIENT_ID"),
			AuthParameters: {
				USERNAME: reqEnv("SUPREME_COURT_USERNAME"),
				PASSWORD: reqEnv("SUPREME_COURT_PASSWORD"),
			},
		}),
	})
	const json = await res.json()
	if (!res.ok) throw new Error(`Cognito ${res.status}: ${JSON.stringify(json).slice(0, 300)}`)
	return json.AuthenticationResult.IdToken
}

async function main() {
	const baseUrl = reqEnv("SUPREME_COURT_API_URL").replace(/\/$/, "")
	const client = new pg.Client({ connectionString: reqEnv("DATABASE_URL") })
	await client.connect()
	const { rows } = await client.query(`
		select u.email, ep.npn_commission_no as npn, ep.roll_no as rn
		from enp_profiles ep
		join users u on u.id = ep.user_id
		where coalesce(trim(ep.npn_commission_no), '') <> '' and coalesce(trim(ep.roll_no), '') <> ''
		order by u.email`)
	await client.end()

	console.log(`SC → ${baseUrl}\nENPs with NPN + roll: ${rows.length}\n`)
	if (!rows.length) return

	const token = await getIdToken()
	for (const row of rows) {
		const npn = withPrefix(row.npn, "NPN-")
		const rn = withPrefix(row.rn, "RN-")
		const res = await fetch(`${baseUrl}/public-use/cs`, {
			method: "POST",
			headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
			body: JSON.stringify({ npn, rn }),
		})
		const body = await res.text()
		const mark = res.ok ? "✓" : "✗"
		console.log(`${mark} ${row.email}  ${npn} / ${rn}  → ${res.status} ${body.slice(0, 120)}`)
	}
}

main().catch(e => {
	console.error(e instanceof Error ? e.message : e)
	process.exit(1)
})
