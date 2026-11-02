#!/usr/bin/env node
/**
 * Resend domain setup helper using apps/backend/.env.
 *
 * Usage:
 *   pnpm --filter backend email:resend:domain -- list
 *   pnpm --filter backend email:resend:domain -- create --domain quanbyit.com
 *   pnpm --filter backend email:resend:domain -- get --id <domain-id>
 *   pnpm --filter backend email:resend:domain -- verify --id <domain-id>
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

function requiredArg(name) {
	const value = arg(name)?.trim()
	if (!value) throw new Error(`Missing --${name}`)
	return value
}

async function resend(path, init = {}) {
	const response = await fetch(`https://api.resend.com${path}`, {
		...init,
		headers: {
			"Authorization": `Bearer ${requiredEnv("RESEND_API_KEY")}`,
			"Content-Type": "application/json",
			...init.headers,
		},
	})
	const text = await response.text()
	const body = text ? JSON.parse(text) : null
	if (!response.ok) {
		if (response.status === 401 && body?.name === "restricted_api_key") {
			throw new Error(
				"Resend API key is send-only. Email sending can still work, but domain list/create/verify needs a Resend API key with Domains permission."
			)
		}
		throw new Error(`Resend ${response.status}: ${JSON.stringify(body ?? text, null, 2)}`)
	}
	return body
}

function print(value) {
	console.log(JSON.stringify(value, null, 2))
}

const args = process.argv.slice(2).filter(value => value !== "--")
const command = args[0]

switch (command) {
	case "list": {
		print(await resend("/domains"))
		break
	}
	case "create": {
		const payload = { name: requiredArg("domain") }
		const customReturnPath = arg("return-path")?.trim()
		if (customReturnPath) payload.custom_return_path = customReturnPath
		print(
			await resend("/domains", {
				method: "POST",
				body: JSON.stringify(payload),
			})
		)
		break
	}
	case "get": {
		print(await resend(`/domains/${requiredArg("id")}`))
		break
	}
	case "verify": {
		print(await resend(`/domains/${requiredArg("id")}/verify`, { method: "POST" }))
		break
	}
	default:
		console.error(
			"Usage: pnpm --filter backend email:resend:domain -- <list|create|get|verify> [--domain domain] [--id domain-id]"
		)
		process.exit(1)
}
