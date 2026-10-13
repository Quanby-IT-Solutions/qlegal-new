/**
 * Smoke-test the e-Snapped invoice flow (auth → create → send → status) against the
 * test API with the same signing as the backend client.
 *
 * Usage (from apps/backend, ESNAPPED_* set in .env):
 *   node --import tsx scripts/esnapped-invoice-probe.mts --email you@example.com [--amount 150] [--no-send]
 *   node --import tsx scripts/esnapped-invoice-probe.mts --status <invoiceId>
 */
import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { config } from "dotenv"

import signing from "../src/services/esnapped/esnapped-signing.ts"

const { canonicalizeJson, esnappedTimestamp, signEsnappedRequest } = signing

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const { values } = parseArgs({
	options: {
		"email": { type: "string" },
		"amount": { type: "string", default: "150" },
		"status": { type: "string" },
		"no-send": { type: "boolean", default: false },
	},
})

function required(name: string): string {
	const value = process.env[name]?.trim()
	if (!value) {
		console.error(`${name} is not set in apps/backend/.env`)
		process.exit(1)
	}
	return value
}

const API = required("ESNAPPED_API_URL").replace(/\/$/, "")
const SECRET = required("ESNAPPED_HMAC_SECRET")

async function call<T>(
	method: string,
	path: string,
	opts: { token?: string; body?: unknown; idem?: string } = {}
) {
	const body = opts.body === undefined ? "" : canonicalizeJson(opts.body)
	const timestamp = esnappedTimestamp()
	const headers: Record<string, string> = {
		Accept: "application/json",
		...(body ? { "Content-Type": "application/json" } : {}),
	}
	if (opts.token) {
		headers.Authorization = `Bearer ${opts.token}`
		headers["X-Timestamp"] = timestamp
		headers["X-Signature"] = signEsnappedRequest({ method, path, body, timestamp, secret: SECRET })
		headers["X-Correlation-ID"] = randomUUID()
	}
	if (opts.idem) headers["Idempotency-Key"] = opts.idem

	const res = await fetch(`${API}${path}`, { method, headers, body: body || undefined })
	const text = await res.text()
	console.log(`${method} ${path} → ${res.status}`)
	if (!res.ok) {
		console.error(text)
		process.exit(1)
	}
	return (text.trim() ? JSON.parse(text) : {}) as T
}

const auth = await call<{ access_token: string; expires_in?: number }>("POST", "/api/v1/auth", {
	body: { username: required("ESNAPPED_USERNAME"), password: required("ESNAPPED_PASSWORD") },
})
const token = auth.access_token
console.log(`Authenticated (expires_in=${auth.expires_in ?? "?"}s)`)

if (values.status) {
	const status = await call("GET", `/api/v1/invoices/${encodeURIComponent(values.status)}/status`, {
		token,
	})
	console.log(JSON.stringify(status, null, 2))
	process.exit(0)
}

if (!values.email) {
	console.error(
		"Pass --email <customer email> (the test invoice is emailed there) or --status <invoiceId>"
	)
	process.exit(1)
}

const amount = Number(values.amount)
const merchantReference = `QLPROBE${Date.now().toString(36).toUpperCase()}`
const due = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
const invoice = await call<{
	id: string
	referenceNo: string
	status: string
	totalAmountDue: number
}>("POST", "/api/v1/invoices", {
	token,
	idem: randomUUID(),
	body: {
		merchantReference,
		customer: { type: "B2C", firstName: "Probe", lastName: "Client", email: values.email },
		billing: { address1: "Manila", address2: "Metro Manila", countryCode: "PH" },
		items: [{ productName: "Notarial services (probe)", quantity: 1, unitPrice: amount }],
		currency: "PHP",
		dueDate: due,
		notes: "QLegal e-Snapped integration probe — do not pay.",
	},
})
console.log(JSON.stringify(invoice, null, 2))

if (!values["no-send"]) {
	const sent = await call("POST", `/api/v1/invoices/${encodeURIComponent(invoice.id)}/send`, {
		token,
	})
	console.log(JSON.stringify(sent, null, 2))
}

const status = await call("GET", `/api/v1/invoices/${encodeURIComponent(invoice.id)}/status`, {
	token,
})
console.log(JSON.stringify(status, null, 2))
console.log(
	`\nmerchantReference=${merchantReference} invoiceId=${invoice.id} referenceNo=${invoice.referenceNo}`
)
