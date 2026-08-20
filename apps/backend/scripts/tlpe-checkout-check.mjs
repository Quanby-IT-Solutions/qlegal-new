/**
 * One-off: verify live TLPE /options + GCash checkout + payment page load.
 * Run: node scripts/tlpe-checkout-check.mjs
 */
import { createHmac, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const env = Object.fromEntries(
	readFileSync(resolve(__dirname, "../.env"), "utf8")
		.split("\n")
		.filter(l => l && !l.startsWith("#") && l.includes("="))
		.map(l => {
			const i = l.indexOf("=")
			return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
		})
)

const AUTH = env.TLPE_AUTHORIZATION
const SECRET = env.TLPE_SECRET
const API = env.TLPE_API_URL?.replace(/\/$/, "")
const CALLBACK =
	env.TLPE_CALLBACK_URL?.trim() ||
	`${env.PUBLIC_APP_URL?.replace(/\/$/, "") || "http://localhost:3001"}/tokens?payment=return`

function signJwt(payload) {
	const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")
	const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
	const data = `${header}.${body}`
	const sig = createHmac("sha256", SECRET).update(data).digest("base64url")
	return `${data}.${sig}`
}

console.log(`API: ${API}`)
console.log(`Callback: ${CALLBACK}`)

const optsRes = await fetch(`${API}/options`, {
	headers: { Authorization: AUTH, "Content-Type": "application/json" },
})
const optsBody = await optsRes.text()
if (!optsRes.ok) {
	console.error(`GET /options failed: HTTP ${optsRes.status}`)
	console.error(optsBody.slice(0, 500))
	process.exit(1)
}
const opts = JSON.parse(optsBody)
console.log("Brands:", opts.map(o => o.value).join(", "))

const gcash = opts.find(o => o.value === "GCash")
if (!gcash) {
	console.error("GCash not in options")
	process.exit(1)
}

const now = Math.floor(Date.now() / 1000)
const payload = {
	iss: "TLPE",
	sub: "TLPE Base Router Authentication",
	aud: "TLPE Base Router",
	exp: now + 300,
	iat: now,
	jti: randomUUID(),
	method: "POST",
	path: "/checkout",
	data: {
		customer: {
			first_name: "Verify",
			last_name: "Probe",
			billing_address: {
				line1: "Philippines",
				line2: "N/A",
				city_municipality: "Manila",
				zip: "1000",
				state_province_region: "NCR",
				country_code: "PH",
			},
			shipping_address: {
				line1: "Philippines",
				line2: "N/A",
				city_municipality: "Manila",
				zip: "1000",
				state_province_region: "NCR",
				country_code: "PH",
			},
			contact: { email: "verify@qlegal.local", mobile: "+639171234567" },
		},
		payment: {
			description: "Checkout page verify",
			amount: 50,
			currency: "PHP",
			option: gcash.code,
			merchant_reference_id: `checkout-check-${Date.now()}`,
		},
		route: { callback_url: CALLBACK, notify_user: false },
		time_offset: "+08:00",
	},
}

const jwt = signJwt(payload)
const checkoutRes = await fetch(`${API}/checkout`, {
	method: "POST",
	headers: { Authorization: AUTH, "Content-Type": "application/json" },
	body: JSON.stringify({ payload: jwt }),
})
const checkout = await checkoutRes.json()
const code = checkout.data?.status_code ?? checkoutRes.status
const desc = checkout.data?.status_description ?? checkout.message ?? ""
const paymentUrl = checkout.data?.payment_url ?? ""

console.log(`Checkout: ${code} ${desc}`)
if (!paymentUrl) {
	console.error(JSON.stringify(checkout, null, 2).slice(0, 1500))
	process.exit(1)
}

console.log(`Payment URL: ${paymentUrl.slice(0, 80)}…`)

const pageRes = await fetch(paymentUrl, { redirect: "follow" })
console.log(`Payment page HTTP: ${pageRes.status} ${pageRes.url}`)
const html = await pageRes.text()
const title = html.match(/<title[^>]*>([^<]+)</i)?.[1]?.trim()
console.log(`Page title: ${title ?? "(none)"}`)
if (pageRes.ok && !/error|invalid|unauthorized/i.test(title ?? "")) {
	console.log("OK — AltPayNet checkout page appears to load.")
} else {
	console.log("WARN — page may not be a valid checkout (check URL manually).")
}
