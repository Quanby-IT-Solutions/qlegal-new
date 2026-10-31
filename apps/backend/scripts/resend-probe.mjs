#!/usr/bin/env node
/**
 * Sends one Resend test email using apps/backend/.env.
 *
 * Usage:
 *   pnpm --filter backend email:resend:probe -- --to you@example.com
 *
 * Optional:
 *   --from "Quanby Legal <noreply@verified-domain.com>"
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
loadEnv(resolve(__dirname, "../.env"))

function loadEnv(path) {
	if (!existsSync(path)) return
	for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
		const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
		if (!match) continue
		const [, key, rawValue] = match
		if (process.env[key]) continue
		process.env[key] = rawValue
			.replace(/\s+#.*$/, "")
			.trim()
			.replace(/^(['"])(.*)\1$/, "$2")
	}
}

function arg(name) {
	const prefix = `--${name}=`
	const inline = process.argv.find(value => value.startsWith(prefix))
	if (inline) return inline.slice(prefix.length)
	const index = process.argv.indexOf(`--${name}`)
	return index >= 0 ? process.argv[index + 1] : undefined
}

function requiredEnv(name) {
	const value = process.env[name]?.trim()
	if (!value) throw new Error(`Missing ${name}`)
	return value
}

const to = arg("to")?.trim()
if (!to) {
	console.error(
		"Missing --to recipient. Example: pnpm --filter backend email:resend:probe -- --to you@example.com"
	)
	process.exit(1)
}

const from = arg("from")?.trim() || process.env.RESEND_FROM_EMAIL?.trim()
if (!from) {
	console.error("Missing RESEND_FROM_EMAIL or --from. Use a sender on a verified Resend domain.")
	process.exit(1)
}

const key = requiredEnv("RESEND_API_KEY")
const response = await fetch("https://api.resend.com/emails", {
	method: "POST",
	headers: {
		"Authorization": `Bearer ${key}`,
		"Content-Type": "application/json",
	},
	body: JSON.stringify({
		from,
		to: [to],
		subject: "QLegal Resend test",
		text: "This is a QLegal Resend configuration test.",
		html: "<p>This is a QLegal Resend configuration test.</p>",
	}),
})

const body = await response.text()
if (!response.ok) {
	console.error(`Resend probe failed: ${response.status} ${body.slice(0, 800)}`)
	process.exit(1)
}

console.log(`Resend probe sent to ${to}: ${body}`)
