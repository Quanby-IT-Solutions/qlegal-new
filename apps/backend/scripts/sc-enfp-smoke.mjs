#!/usr/bin/env node
/**
 * SC ENF(P) API smoke test against live credentials in apps/backend/.env
 *
 * Usage (from apps/backend):
 *   pnpm sc:smoke              # Cognito IdToken + POST /public-use/cs (safe)
 *   pnpm sc:smoke -- --cs      # same as default
 *   pnpm sc:smoke -- --consolidated   # ALSO creates a real SC registry row (prod!)
 *   pnpm sc:smoke -- --consolidated --upload   # ...and uploads a 1-page test PDF (presign → PUT → confirm)
 *   pnpm sc:smoke -- --env=staging ...         # overlay apps/backend/.env.sc-staging.local (SC UAT)
 *
 * Required env: SUPREME_COURT_API_URL, SUPREME_COURT_AUTH_URL, SUPREME_COURT_CLIENT_ID,
 *   SUPREME_COURT_USERNAME, SUPREME_COURT_PASSWORD, SUPREME_COURT_NFN
 * For --cs / --consolidated also: SC_SMOKE_NPN, SC_SMOKE_RN (or pass --npn= --rn=)
 */
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"

const __dirname = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const envName = args.find(a => a.startsWith("--env="))?.slice("--env=".length)

config({ path: resolve(__dirname, "../.env") })
if (envName) {
	const overlayPath = resolve(__dirname, `../.env.sc-${envName}.local`)
	if (!existsSync(overlayPath)) {
		console.error(`Missing ${overlayPath}`)
		process.exit(1)
	}
	config({ path: overlayPath, override: true })
}

const wantConsolidated = args.includes("--consolidated")
const wantUpload = args.includes("--upload")
const npnArg = args.find(a => a.startsWith("--npn="))?.slice("--npn=".length)
const rnArg = args.find(a => a.startsWith("--rn="))?.slice("--rn=".length)

function reqEnv(name) {
	const v = process.env[name]?.trim()
	if (!v) {
		console.error(
			`Missing ${name} in apps/backend/${envName ? `.env.sc-${envName}.local` : ".env"}`
		)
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
	console.log(
		`✓ Cognito auth OK (${kind}, expiresIn=${json.AuthenticationResult?.ExpiresIn ?? "?"})`
	)
	return token
}

async function scPost(baseUrl, path, token, body) {
	const url = `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
	const res = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"Authorization": `Bearer ${token}`,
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

	console.log(`SC smoke [${envName ?? "default .env"}] → ${baseUrl}`)
	console.log(
		`Mode: ${wantConsolidated ? "auth + /cs + /consolidated (CREATES RECORD)" : "auth + /cs only"}`
	)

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

	console.warn(`\n⚠ Creating a real notarial registry row on ${baseUrl}…`)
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
	const nrn = consolidated.json.notarialRegistryNumber
	console.log(`✓ /public-use/consolidated →`, {
		nrid: consolidated.json.notarialRegistryID,
		nrn,
		message: consolidated.json.message,
	})

	if (!wantUpload) {
		console.log("\nDone. Add --upload to also test presign → S3 PUT → confirm.")
		return
	}

	const documentType = "acknowledgments"
	const fileName = "qlegal-sc-smoke-test.pdf"
	const contentType = "application/pdf"
	const presign = await scPost(baseUrl, "/upload/presign", token, {
		notarialRegistryNumber: nrn,
		notarialDocumentType: documentType,
		files: [{ fileName, contentType }],
	})
	const file = presign.json.files?.[0]
	if (!presign.ok || !file?.uploadUrl || !file?.s3Key) {
		console.error(`✗ /upload/presign ${presign.status}:`, presign.json)
		process.exit(1)
	}
	console.log(`✓ /upload/presign → s3Key=${file.s3Key}`)

	const put = await fetch(file.uploadUrl, {
		method: "PUT",
		headers: { "Content-Type": contentType },
		body: minimalPdf("QLegal SC smoke test - safe to ignore"),
	})
	if (!put.ok) {
		console.error(`✗ S3 PUT ${put.status}: ${(await put.text()).slice(0, 400)}`)
		process.exit(1)
	}
	console.log(`✓ S3 PUT ${put.status}`)

	const confirm = await scPost(baseUrl, "/upload/confirm", token, {
		notarialRegistryNumber: nrn,
		notarialDocumentType: documentType,
		fileKeys: [file.s3Key],
	})
	if (!confirm.ok) {
		console.error(`✗ /upload/confirm ${confirm.status}:`, confirm.json)
		process.exit(1)
	}
	console.log(`✓ /upload/confirm →`, confirm.json)
	console.log(`\nDone. Ask SC to verify NRN ${nrn} in the eNotarization Back Office.`)
}

function minimalPdf(text) {
	const stream = `BT /F1 18 Tf 72 720 Td (${text.replace(/[()\\]/g, "")}) Tj ET`
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	]
	let out = "%PDF-1.4\n"
	const offsets = []
	objects.forEach((obj, i) => {
		offsets.push(out.length)
		out += `${i + 1} 0 obj\n${obj}\nendobj\n`
	})
	const xref = out.length
	out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
	for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`
	out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
	return Buffer.from(out, "latin1")
}

main().catch(err => {
	console.error(err instanceof Error ? err.message : err)
	process.exit(1)
})
