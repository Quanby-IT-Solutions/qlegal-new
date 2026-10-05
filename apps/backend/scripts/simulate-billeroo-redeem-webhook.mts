/**
 * POST a simulated Billeroo voucher-redeem notification to a running backend, e.g. to
 * confirm an e-Snapped quote e-invoice without paying it.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/simulate-billeroo-redeem-webhook.mts \
 *     --reference <merchantReference | e-Snapped referenceNo> --company <code> --amount <php> \
 *     [--status OK.00.00] [--url http://127.0.0.1:3000]
 *
 * Uses BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION from .env as the Authorization header when set.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { config } from "dotenv"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const { values } = parseArgs({
	options: {
		reference: { type: "string" },
		voucher: { type: "string" },
		company: { type: "string" },
		amount: { type: "string" },
		status: { type: "string", default: "OK.00.00" },
		url: { type: "string" },
	},
})

if (!values.reference || !values.company) {
	console.error(
		"Required: --reference <merchantReference or referenceNo> --company <Billeroo company code>"
	)
	process.exit(1)
}

const baseUrl = (values.url ?? `http://127.0.0.1:${process.env.PORT ?? "3000"}`).replace(/\/$/, "")
const authorization = process.env.BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?.trim()

const payload = {
	timestamp: new Date().toISOString(),
	transactionReference: values.reference,
	companyCode: values.company,
	...(values.amount ? { voucherAmount: Number(values.amount) } : {}),
	...(values.voucher ? { voucherReference: values.voucher } : {}),
	statusCode: values.status,
	statusDescription: values.status === "OK.00.00" ? "Success" : "Simulated failure",
}

const res = await fetch(`${baseUrl}/api/v1/vouchers/billeroo/webhook/redeem`, {
	method: "POST",
	headers: {
		"Content-Type": "application/json",
		...(authorization ? { Authorization: authorization } : {}),
	},
	body: JSON.stringify(payload),
})
console.log(`POST redeem webhook → ${res.status}`)
console.log(await res.text())
console.log(
	"Check the backend log for the QuoteEinvoiceSyncService outcome (confirmed / mismatch / unmatched)."
)
