#!/usr/bin/env node
/**
 * SC ENF(P) API smoke test against live credentials in apps/backend/.env
 *
 * Usage (from apps/backend):
 *   pnpm sc:smoke              # Cognito IdToken + POST /public-use/cs (safe)
 *   pnpm sc:smoke -- --cs      # same as default
 *   pnpm sc:smoke -- --consolidated   # ALSO creates a real SC registry row (prod!)
 *
 * Required env: SUPREME_COURT_API_URL, SUPREME_COURT_AUTH_URL, SUPREME_COURT_CLIENT_ID,
 *   SUPREME_COURT_USERNAME, SUPREME_COURT_PASSWORD, SUPREME_COURT_NFN
 * For --cs / --consolidated also: SC_SMOKE_NPN, SC_SMOKE_RN (or pass --npn= --rn=)
 */

import { config } from "dotenv"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const args = process.argv.slice(2)
const wantConsolidated = args.includes("--consolidated")
const npnArg = args.find(a => a.startsWith("--npn="))?.slice("--npn=".length)
const rnArg = args.find(a => a.startsWith("--rn="))?.slice("--rn=".length)

function reqEnv(name) {
	const v = process.env[name]?.trim()
	if (!v) {
		console.error(`Missing ${name} in apps/backend/.env`)
		process.exit(1)
	}
	return v
}

function optEnv(name) {
	return process.env[name]?.trim() || ""
}

function normalizeId(value, prefix) {
	const v = value.trim()
	if (!v) return v
	if (v.toUpperCase().startsWith(prefix.toUpperCase())) return v
	return `${prefix}${v}`
}

async function getIdToken() {
	const authUrl = reqEnv("SUPREME_COURT_AUTH_URL")
	const clientId = reqEnv("SUPREME_COURT_CLIENT_ID")
	const username = reqEnv("SUPREME_COURT_USERNAME")
	const password = reqEnv("SUPREME_COURT_PASSWORD")

	const res = await fetch(authUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-amz-json-1.1",
			"X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
		},
		body: JSON.stringify({
			AuthFlow: "USER_PASSWORD_AUTH",
			ClientId: clientId,
			AuthParameters: { USERNAME: username, PASSWORD: password },
		}),
	})
	const json = await res.json()
	if (!res.ok) {
		throw new Error(`Cognito ${res.status}: ${JSON.stringify(json).slice(0, 400)}`)
	}
	const token = json.AuthenticationResult?.IdToken || json.AuthenticationResult?.AccessToken
	if (!token) throw new Error("Cognito response missing IdToken/AccessToken")
	const kind = json.AuthenticationResult?.IdToken ? "IdToken" : "AccessToken(fallback)"
	console.log(`✓ Cognito auth OK (${kind}, expiresIn=${json.AuthenticationResult?.ExpiresIn ?? "?"})`)
	return token
}

async function scPost(baseUrl, path, token, body) {
	const url = `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
	const res = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${token}`,
		},
		body: JSON.stringify(body),
	})
	const raw = await res.text()
	let json = {}
	try {
		json = raw ? JSON.parse(raw) : {}
	} catch {
		json = { raw: raw.slice(0, 400) }
	}
	return { ok: res.ok, status: res.status, json }
}

async function main() {
	const baseUrl = reqEnv("SUPREME_COURT_API_URL")
	const nfn = normalizeId(reqEnv("SUPREME_COURT_NFN"), "NFN-")
	const npn = normalizeId(npnArg || optEnv("SC_SMOKE_NPN"), "NPN-")
	const rn = normalizeId(rnArg || optEnv("SC_SMOKE_RN"), "RN-")

	console.log(`SC smoke → ${baseUrl}`)
	console.log(`Mode: ${wantConsolidated ? "auth + /cs + /consolidated (CREATES RECORD)" : "auth + /cs only"}`)

	const token = await getIdToken()

	if (!npn || !rn) {
		console.error(
			"Set SC_SMOKE_NPN and SC_SMOKE_RN in .env (ENP commission + roll), or pass --npn=NPN-… --rn=RN-…"
		)
		process.exit(1)
	}

	const cs = await scPost(baseUrl, "/public-use/cs", token, { npn, rn })
	if (!cs.ok) {
		console.error(`✗ /public-use/cs ${cs.status}:`, cs.json)
		process.exit(1)
	}
	console.log(`✓ /public-use/cs →`, cs.json)

	if (!wantConsolidated) {
		console.log("\nDone (safe mode). App E2E: Registry → Sync on an act.")
		console.log("To create a real SC row: pnpm sc:smoke -- --consolidated")
		return
	}

	console.warn("\n⚠ Creating a real notarial registry row on SC prod…")
	const now = new Date().toISOString()
	const consolidated = await scPost(baseUrl, "/public-use/consolidated", token, {
		notaryFacilityNumber: nfn,
		notaryPublicNumber: npn,
		rollNumber: rn,
		metaData: {
			dateNotarized: now,
			notarialActType: "acknowledgments",
			notarialPageNumber: 1,
			notarialBookNumber: 1,
			description: "QLegal SC smoke test (safe to ignore)",
			modeOfNotarization: "IEN (In-Person Electronic Notarization)",
			remarks: "Automated smoke test from QLegal sc:smoke",
			dateUpdated: now,
		},
		listOfPrincipals: [
			{
				principalName: "Smoke Test Principal",
				principalAddress: {
					homeStreet: "1 Test Street",
					barangay: "Test",
					cityProvince: "Quezon City",
				},
			},
		],
		listOfWitness: [],
	})

	if (!consolidated.ok) {
		console.error(`✗ /public-use/consolidated ${consolidated.status}:`, consolidated.json)
		process.exit(1)
	}
	console.log(`✓ /public-use/consolidated →`, {
		nrid: consolidated.json.notarialRegistryID,
		nrn: consolidated.json.notarialRegistryNumber,
		message: consolidated.json.message,
	})
	console.log("\nDone. Upload flow is exercised via app Registry Sync when a PDF is attached.")
}

main().catch(err => {
	console.error(err instanceof Error ? err.message : err)
	process.exit(1)
})
