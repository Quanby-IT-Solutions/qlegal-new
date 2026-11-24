#!/usr/bin/env node
/**
 * Read-only SC permission probe. For each SC account (default .env + .env.sc-<name>.local
 * overlays), logs in and POSTs an EMPTY body to every ENF(P) endpoint on every known base URL.
 * Empty bodies never create records: an authorized route answers 400/422 (validation),
 * a forbidden one answers 403.
 *
 * Usage (from apps/backend): node scripts/sc-permission-matrix.mjs
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "dotenv"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ENDPOINTS = [
	"/public-use/cs",
	"/public-use/metadata",
	"/public-use/principal",
	"/public-use/witness",
	"/public-use/consolidated",
	"/upload/presign",
	"/upload/confirm",
]

function loadProfile(name) {
	const base = parse(readFileSync(resolve(__dirname, "../.env")))
	if (name === "default") return base
	const path = resolve(__dirname, `../.env.sc-${name}.local`)
	if (!existsSync(path)) return null
	return { ...base, ...parse(readFileSync(path)) }
}

async function login(p) {
	const res = await fetch(p.SUPREME_COURT_AUTH_URL, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-amz-json-1.1",
			"X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
		},
		body: JSON.stringify({
			AuthFlow: "USER_PASSWORD_AUTH",
			ClientId: p.SUPREME_COURT_CLIENT_ID,
			AuthParameters: { USERNAME: p.SUPREME_COURT_USERNAME, PASSWORD: p.SUPREME_COURT_PASSWORD },
		}),
	})
	const json = await res.json()
	if (!res.ok || !json.AuthenticationResult?.IdToken) {
		return {
			error: `${res.status} ${json.__type ?? ""} ${json.message ?? json.ChallengeName ?? ""}`,
		}
	}
	return { token: json.AuthenticationResult.IdToken }
}

async function main() {
	const profiles = ["default", "staging", "legacy"]
		.map(name => ({ name, env: loadProfile(name) }))
		.filter(p => p.env?.SUPREME_COURT_USERNAME)
	const baseUrls = [...new Set(profiles.map(p => p.env.SUPREME_COURT_API_URL.replace(/\/$/, "")))]

	for (const profile of profiles) {
		const who = `${profile.name} (${profile.env.SUPREME_COURT_USERNAME})`
		const auth = await login(profile.env)
		if (auth.error) {
			console.log(`\n### ${who}: login failed → ${auth.error}`)
			continue
		}
		console.log(`\n### ${who}: login OK`)
		for (const baseUrl of baseUrls) {
			const results = []
			for (const path of ENDPOINTS) {
				const res = await fetch(baseUrl + path, {
					method: "POST",
					headers: { "Content-Type": "application/json", "Authorization": `Bearer ${auth.token}` },
					body: "{}",
				})
				results.push(`${path.replace(/^\/(public-use|upload)\//, "")}=${res.status}`)
			}
			console.log(`  ${baseUrl}\n    ${results.join("  ")}`)
		}
	}
}

main().catch(e => {
	console.error(e instanceof Error ? e.message : e)
	process.exit(1)
})
