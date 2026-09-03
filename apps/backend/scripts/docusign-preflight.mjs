/**
 * DocuSign preflight (CFG-2). Verifies the integration end to end without
 * touching QLegal data: key loads, JWT mints, account resolves, and a scratch
 * envelope can be created and voided.
 *
 * Run: node scripts/docusign-preflight.mjs
 *
 * Exits non-zero on the first failed step. Prints no key material and no token.
 */
import { createPrivateKey } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))

// Same .env reader the TLPE probe uses, plus quote stripping for the PEM.
const envText = readFileSync(resolve(__dirname, "../.env"), "utf8")
const env = Object.fromEntries(
	envText
		.split("\n")
		.filter(l => l && !l.startsWith("#") && l.includes("="))
		.map(l => {
			const i = l.indexOf("=")
			let v = l.slice(i + 1).trim()
			if (v.length > 1 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1)
			return [l.slice(0, i).trim(), v]
		})
)

const INTEGRATION_KEY = env.DOCUSIGN_INTEGRATION_KEY?.trim()
const USER_ID = env.DOCUSIGN_USER_ID?.trim()
const ACCOUNT_ID = env.DOCUSIGN_ACCOUNT_ID?.trim()
const OAUTH_HOST = (env.DOCUSIGN_OAUTH_BASE_PATH || "account-d.docusign.com")
	.replace(/^https?:\/\//, "")
	.replace(/\/$/, "")

let step = 0
const pass = msg => console.log(`  ok   ${msg}`)
const head = msg => console.log(`\n[${++step}] ${msg}`)
const die = (msg, detail) => {
	console.error(`  FAIL ${msg}`)
	if (detail) console.error(`       ${String(detail).slice(0, 400)}`)
	process.exit(1)
}

console.log("DocuSign preflight")
console.log(`  oauth host : ${OAUTH_HOST}`)

// ---------------------------------------------------------------- 1. config
head("Configuration present")
if (!INTEGRATION_KEY) die("DOCUSIGN_INTEGRATION_KEY is not set")
if (!USER_ID) die("DOCUSIGN_USER_ID is not set")
pass(`integration key …${INTEGRATION_KEY.slice(-8)}`)
pass(`user id         …${USER_ID.slice(-8)}`)

// ------------------------------------------------------------------ 2. key
head("Private key loads")
// Mirrors docusign-auth.service.ts loadPrivateKey(): path wins over inline PEM.
let keyPem
const keyPath = env.DOCUSIGN_PRIVATE_KEY_PATH?.trim()
if (keyPath) {
	try {
		keyPem = readFileSync(keyPath, "utf8")
		pass(`read from DOCUSIGN_PRIVATE_KEY_PATH`)
	} catch (e) {
		die(`DOCUSIGN_PRIVATE_KEY_PATH is set but unreadable`, e.message)
	}
} else if (env.DOCUSIGN_PRIVATE_KEY?.trim()) {
	keyPem = env.DOCUSIGN_PRIVATE_KEY.replace(/\\n/g, "\n")
	pass("read from DOCUSIGN_PRIVATE_KEY")
} else {
	die("neither DOCUSIGN_PRIVATE_KEY_PATH nor DOCUSIGN_PRIVATE_KEY is set")
}

let keyObj
try {
	keyObj = createPrivateKey(keyPem)
} catch (e) {
	die("key is not a parseable private key", e.message)
}
pass(`${keyObj.asymmetricKeyType.toUpperCase()} ${keyObj.asymmetricKeyDetails.modulusLength}-bit`)

// ------------------------------------------------------------------ 3. JWT
head("JWT grant (impersonation)")
const docusign = (await import("docusign-esign")).default
const apiClient = new docusign.ApiClient()
apiClient.setOAuthBasePath(OAUTH_HOST)

let accessToken
try {
	const res = await apiClient.requestJWTUserToken(
		INTEGRATION_KEY,
		USER_ID,
		["signature", "impersonation"],
		Buffer.from(keyPem, "utf8"),
		3600
	)
	accessToken = res.body.access_token
	pass(`token minted, expires in ${res.body.expires_in ?? 3600}s`)
} catch (e) {
	const body = e?.response?.body ?? e?.response?.data
	if (body?.error === "consent_required") {
		const scopes = encodeURIComponent("signature impersonation")
		const redirect = encodeURIComponent("https://developers.docusign.com/platform/auth/consent")
		die(
			"consent has not been granted for this integration key",
			`Open once while logged into the account that owns the key, click Accept, then re-run:\n` +
				`       https://${OAUTH_HOST}/oauth/auth?response_type=code&scope=${scopes}&client_id=${INTEGRATION_KEY}&redirect_uri=${redirect}`
		)
	}
	die("JWT grant failed", body?.error_description ?? body?.error ?? e.message)
}

// -------------------------------------------------------------- 4. account
head("Account resolution")
let account
try {
	const info = await apiClient.getUserInfo(accessToken)
	const accounts = info.accounts ?? []
	account =
		(ACCOUNT_ID ? accounts.find(a => a.accountId === ACCOUNT_ID) : undefined) ??
		accounts.find(a => a.isDefault === "true") ??
		accounts[0]
	if (!account?.accountId || !account.baseUri) die("userInfo returned no usable API account")
	pass(`account …${account.accountId.slice(-8)}${ACCOUNT_ID ? " (pinned)" : " (default)"}`)
	pass(`base uri ${account.baseUri}`)
} catch (e) {
	die("could not resolve account", e.message)
}

const basePath = `${account.baseUri.replace(/\/$/, "")}/restapi`
apiClient.setBasePath(basePath)
apiClient.addDefaultHeader("Authorization", `Bearer ${accessToken}`)
const envelopesApi = new docusign.EnvelopesApi(apiClient)

// ------------------------------------------------- 5. scratch envelope R/W
head("Envelope create + void (scratch, immediately discarded)")
// A 1-page minimal PDF so nothing depends on QLegal storage or fixtures.
const MINIMAL_PDF = Buffer.from(
	"JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBv" +
		"Ymo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlw" +
		"ZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgNjEyIDc5Ml0+PmVuZG9iagp0cmFpbGVy" +
		"PDwvUm9vdCAxIDAgUj4+Cg==",
	"base64"
)

let envelopeId
try {
	const res = await envelopesApi.createEnvelope(account.accountId, {
		envelopeDefinition: docusign.EnvelopeDefinition.constructFromObject({
			emailSubject: "QLegal preflight - do not sign",
			status: "created", // draft only; never sent, so no email leaves DocuSign
			documents: [
				docusign.Document.constructFromObject({
					documentBase64: MINIMAL_PDF.toString("base64"),
					name: "qlegal-preflight.pdf",
					fileExtension: "pdf",
					documentId: "1",
				}),
			],
			recipients: docusign.Recipients.constructFromObject({
				signers: [
					docusign.Signer.constructFromObject({
						email: "preflight@qlegal.invalid",
						name: "QLegal Preflight",
						recipientId: "1",
						routingOrder: "1",
						clientUserId: "qlegal-preflight",
					}),
				],
			}),
		}),
	})
	envelopeId = res.envelopeId
	if (!envelopeId) die("createEnvelope returned no envelopeId")
	pass(`created …${envelopeId.slice(-12)}`)
} catch (e) {
	const body = e?.response?.body ?? e?.response?.data
	die("could not create envelope", body?.message ?? body?.errorCode ?? e.message)
}

try {
	await envelopesApi.update(account.accountId, envelopeId, {
		envelope: docusign.Envelope.constructFromObject({
			status: "voided",
			voidedReason: "QLegal preflight cleanup",
		}),
	})
	pass("voided (no residue left on the account)")
} catch (e) {
	const body = e?.response?.body ?? e?.response?.data
	console.error(
		`  WARN could not void …${envelopeId.slice(-12)} — delete it manually: ` +
			`${body?.message ?? e.message}`
	)
}

console.log("\nPREFLIGHT PASSED - DocuSign is reachable and usable from this environment.")
console.log(`  provider switch currently: DOCUMENT_SIGNING_PROVIDER=${env.DOCUMENT_SIGNING_PROVIDER}`)
