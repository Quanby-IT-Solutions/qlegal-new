#!/usr/bin/env node
/**
 * play-upload.mjs — TS-07 / D-07: distribute a signed .aab to Google Play **internal testing**.
 *
 * Usage:
 *   node scripts/mobile/play-upload.mjs --aab <path> --package <applicationId> [--track internal]
 *                                       [--release-name <name>] [--notes <text>] [--dry-run]
 *
 * Credentials come from the environment, never from a file in the repository (TS-08):
 *   PLAY_SERVICE_ACCOUNT_JSON   the service-account key JSON, as a secret
 *
 * Why this is written out rather than delegated to a marketplace action: the upload is a release
 * capability the Client has to be able to run themselves after handover (D-15, OBJ-07), against
 * their own accounts, from their own runner. A hand-rolled call to Google's published API is
 * inspectable and pinned; an action is a third-party dependency in the release path that can move.
 *
 * The Play edit protocol is a transaction: open an edit, upload into it, point a track at the
 * uploaded version, then commit. Nothing is visible to testers until the commit succeeds, so a
 * failure part-way leaves the track untouched rather than half-updated.
 */
import { createSign } from "node:crypto"
import { readFileSync, statSync } from "node:fs"
import { pathToFileURL } from "node:url"

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token"
const PUBLISHER_SCOPE = "https://www.googleapis.com/auth/androidpublisher"
const API_ROOT = "https://androidpublisher.googleapis.com"

const base64url = input =>
	Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

/**
 * A signed JWT asserting the service account's identity. Google exchanges it for an access token;
 * the private key itself never leaves the runner.
 */
export function createJwtAssertion(serviceAccount, { now, lifetimeSeconds = 3600 } = {}) {
	const issuedAt = Math.floor(now / 1000)
	const header = { alg: "RS256", typ: "JWT" }
	const claims = {
		iss: serviceAccount.client_email,
		scope: PUBLISHER_SCOPE,
		aud: OAUTH_TOKEN_URL,
		iat: issuedAt,
		exp: issuedAt + lifetimeSeconds,
	}

	const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`
	const signer = createSign("RSA-SHA256")
	signer.update(signingInput)
	return `${signingInput}.${signer.sign(serviceAccount.private_key, "base64url")}`
}

/**
 * A release is `completed` on the internal track: internal testing has no staged rollout, and a
 * `draft` release would upload successfully while remaining invisible to the testers the milestone
 * is being demonstrated to — a failure mode that looks exactly like success in the logs.
 */
export function internalTrackPayload({ versionCodes, releaseName, notes }) {
	return {
		track: "internal",
		releases: [
			{
				status: "completed",
				name: releaseName,
				versionCodes: versionCodes.map(String),
				...(notes
					? { releaseNotes: [{ language: "en-US", text: notes.slice(0, 500) }] }
					: {}),
			},
		],
	}
}

export function parseServiceAccount(raw) {
	let parsed
	try {
		parsed = JSON.parse(raw)
	} catch (error) {
		throw new Error(`PLAY_SERVICE_ACCOUNT_JSON is not valid JSON: ${error.message}`)
	}
	for (const field of ["client_email", "private_key", "type"]) {
		if (!parsed[field]) throw new Error(`PLAY_SERVICE_ACCOUNT_JSON is missing "${field}"`)
	}
	if (parsed.type !== "service_account")
		throw new Error(`PLAY_SERVICE_ACCOUNT_JSON is a "${parsed.type}" key, not a service account`)
	return parsed
}

/** Every response is checked: a silent 4xx here means "the build was never distributed". */
async function request(fetchImpl, url, options, description) {
	const response = await fetchImpl(url, options)
	if (!response.ok) {
		const body = await response.text().catch(() => "")
		throw new Error(`${description} failed — HTTP ${response.status} ${body.slice(0, 400)}`)
	}
	return response.status === 204 ? {} : response.json()
}

export async function fetchAccessToken({ serviceAccount, fetchImpl, now }) {
	const body = new URLSearchParams({
		grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
		assertion: createJwtAssertion(serviceAccount, { now }),
	})
	const token = await request(
		fetchImpl,
		OAUTH_TOKEN_URL,
		{ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body },
		"OAuth token exchange"
	)
	if (!token.access_token) throw new Error("OAuth token exchange returned no access_token")
	return token.access_token
}

/**
 * Open edit → upload bundle → set track → commit. Returns what was published, so the caller can
 * report the version code that actually reached the track rather than the one it intended to send.
 */
export async function publishBundle({
	packageName,
	bundle,
	releaseName,
	notes,
	accessToken,
	fetchImpl,
	log = () => {},
}) {
	const authorization = { authorization: `Bearer ${accessToken}` }
	const editsUrl = `${API_ROOT}/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits`

	const edit = await request(
		fetchImpl,
		editsUrl,
		{ method: "POST", headers: authorization },
		"Opening a Play edit"
	)
	log(`edit ${edit.id} opened`)

	const uploaded = await request(
		fetchImpl,
		`${API_ROOT}/upload/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits/${edit.id}/bundles?uploadType=media`,
		{
			method: "POST",
			headers: { ...authorization, "content-type": "application/octet-stream" },
			body: bundle,
		},
		"Uploading the app bundle"
	)
	log(`version code ${uploaded.versionCode} uploaded`)

	await request(
		fetchImpl,
		`${API_ROOT}/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits/${edit.id}/tracks/internal`,
		{
			method: "PUT",
			headers: { ...authorization, "content-type": "application/json" },
			body: JSON.stringify(
				internalTrackPayload({ versionCodes: [uploaded.versionCode], releaseName, notes })
			),
		},
		"Assigning the internal track"
	)

	await request(
		fetchImpl,
		`${API_ROOT}/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits/${edit.id}:commit`,
		{ method: "POST", headers: authorization },
		"Committing the Play edit"
	)

	return { editId: edit.id, versionCode: uploaded.versionCode, track: "internal" }
}

function readArg(name, fallback) {
	const index = process.argv.indexOf(`--${name}`)
	return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

async function main() {
	const aab = readArg("aab")
	const packageName = readArg("package")
	const dryRun = process.argv.includes("--dry-run")

	if (!aab || !packageName) {
		console.error("Usage: play-upload.mjs --aab <path> --package <applicationId> [--dry-run]")
		process.exit(2)
	}
	if (!statSync(aab).isFile()) throw new Error(`${aab} is not a file`)

	const raw = process.env.PLAY_SERVICE_ACCOUNT_JSON
	if (!raw) {
		console.error(
			"\n✗ PLAY_SERVICE_ACCOUNT_JSON is not set.\n" +
				"  Google Play distribution needs the Client-owned Play account and a service-account\n" +
				"  key (D-01 access item A-13). The build artifact is produced regardless; it simply is\n" +
				"  not distributed. See docs/deployment/D-15-mobile-build-release-runbook.md §6.\n"
		)
		process.exit(1)
	}

	const serviceAccount = parseServiceAccount(raw)
	if (dryRun) {
		console.log(
			`✓ Dry run — would upload ${aab} to ${packageName} internal track as ${serviceAccount.client_email}`
		)
		return
	}

	const accessToken = await fetchAccessToken({ serviceAccount, fetchImpl: fetch, now: Date.now() })
	const result = await publishBundle({
		packageName,
		bundle: readFileSync(aab),
		releaseName: readArg("release-name", undefined),
		notes: readArg("notes", undefined),
		accessToken,
		fetchImpl: fetch,
		log: message => console.log(`  · ${message}`),
	})

	console.log(
		`\n✓ Distributed to Google Play internal testing — version code ${result.versionCode}\n`
	)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch(error => {
		console.error(`\n✗ ${error.message}\n`)
		process.exit(1)
	})
}
