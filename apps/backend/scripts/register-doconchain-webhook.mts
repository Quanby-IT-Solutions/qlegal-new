/**
 * Register this environment's DocOnChain webhook receiver (one time per environment).
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/register-doconchain-webhook.mts \
 *     --url https://<api-host>/api/v1/doconchain/webhook \
 *     [--name "QLegal staging"] [--token <bearer>] [--api https://stg-api2.doconchain.com] \
 *     [--events project.completed,project.signed,project.validated]
 *
 * Bearer defaults to DOCONCHAIN_API_TOKEN. Do not mint one via /generate/token for an email the
 * backend also uses — minting revokes that email's previous token.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { config } from "dotenv"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const DEFAULT_EVENTS = ["project.completed", "project.signed", "project.validated"]

const { values } = parseArgs({
	options: {
		url: { type: "string" },
		name: { type: "string" },
		token: { type: "string" },
		api: { type: "string" },
		events: { type: "string" },
	},
})

const receiverUrl = values.url?.trim()
if (!receiverUrl || !/^https:\/\//i.test(receiverUrl)) {
	console.error("Required: --url https://<api-host>/api/v1/doconchain/webhook (public HTTPS)")
	process.exit(1)
}

const token = (values.token ?? process.env.DOCONCHAIN_API_TOKEN ?? "").trim()
if (!token) {
	console.error("Missing bearer: pass --token or set DOCONCHAIN_API_TOKEN in apps/backend/.env")
	process.exit(1)
}

const apiBase = (values.api ?? process.env.DOCONCHAIN_API_URL ?? "").trim().replace(/\/+$/, "")
if (!apiBase) {
	console.error("Missing DocOnChain host: pass --api or set DOCONCHAIN_API_URL")
	process.exit(1)
}
const apiV2 = /\/api\/v2$/i.test(apiBase) ? apiBase : `${apiBase}/api/v2`

const events = (values.events?.split(",") ?? DEFAULT_EVENTS).map(e => e.trim()).filter(Boolean)
const name = values.name?.trim() || `QLegal ${process.env.NODE_ENV ?? "env"}`

const form = new FormData()
form.append("name", name)
form.append("url", receiverUrl)
events.forEach((event, i) => form.append(`events[${i}]`, event))

const res = await fetch(`${apiV2}/webhooks?user_type=ENTERPRISE_API`, {
	method: "POST",
	headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
	body: form,
})
const text = await res.text()

if (res.status === 409) {
	console.log(`A webhook for ${receiverUrl} is already registered (409). Nothing to do.`)
	process.exit(0)
}
if (!res.ok) {
	console.error(`DocOnChain rejected the webhook (${res.status}): ${text.slice(0, 600)}`)
	process.exit(1)
}

console.log(`Registered "${name}" → ${receiverUrl} for ${events.join(", ")}`)
console.log(text)
console.log(
	"\nNext: put the signing secret DocOnChain gives you in DOCONCHAIN_WEBHOOK_SECRET for this environment and redeploy."
)
