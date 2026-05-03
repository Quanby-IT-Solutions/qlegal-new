import { createHash, randomUUID } from "node:crypto"

import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

interface TokenCacheEntry {
	token: string
	expiresAtMs: number
}

function parseJwtExpMs(token: string): number | null {
	const parts = token.split(".")
	if (parts.length < 2) return null
	try {
		const pad = parts[1]!.replace(/-/g, "+").replace(/_/g, "/")
		const json = Buffer.from(pad + "==".slice((pad.length + 3) % 4), "base64").toString("utf8")
		const payload = JSON.parse(json) as { exp?: number }
		if (typeof payload.exp === "number") return payload.exp * 1000
	} catch {
		return null
	}
	return null
}

function buildMultipartBody(
	boundary: string,
	fields: Record<string, string>,
	files?: Record<string, { filename: string; contentType: string; data: Buffer }>
): Buffer {
	const chunks: Buffer[] = []
	for (const [k, v] of Object.entries(fields)) {
		chunks.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
				"utf8"
			)
		)
	}
	if (files) {
		for (const [k, f] of Object.entries(files)) {
			const head = Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${k}"; filename="${f.filename}"\r\nContent-Type: ${f.contentType}\r\n\r\n`,
				"utf8"
			)
			chunks.push(head, f.data, Buffer.from("\r\n", "utf8"))
		}
	}
	chunks.push(Buffer.from(`--${boundary}--\r\n`, "utf8"))
	return Buffer.concat(chunks)
}

@Injectable()
export class DoconchainAdapterService {
	private readonly log = new Logger(DoconchainAdapterService.name)
	private readonly tokenCache = new Map<string, TokenCacheEntry>()

	isConfigured(): boolean {
		return Boolean(
			env.DOCONCHAIN_API_URL && env.DOCONCHAIN_CLIENT_KEY && env.DOCONCHAIN_CLIENT_SECRET
		)
	}

	clearTokenCacheForEmail(email: string): void {
		this.tokenCache.delete(email.toLowerCase().trim())
	}

	async getAccessToken(enpEmail: string): Promise<string> {
		const staticToken = env.DOCONCHAIN_API_TOKEN
		if (staticToken) return staticToken

		const baseUrl = env.DOCONCHAIN_API_URL
		const clientKey = env.DOCONCHAIN_CLIENT_KEY
		const clientSecret = env.DOCONCHAIN_CLIENT_SECRET
		if (!baseUrl || !clientKey || !clientSecret) {
			return `mock_dc_token_${createHash("sha256").update(enpEmail).digest("hex").slice(0, 32)}`
		}

		const emailPrimary = enpEmail.trim()
		const emailFallback = env.DOCONCHAIN_ORG_EMAIL?.trim() ?? emailPrimary
		const tryEmails = emailFallback === emailPrimary ? [emailPrimary] : [emailPrimary, emailFallback]

		for (const email of tryEmails) {
			const cacheKey = email.toLowerCase()
			const cached = this.tokenCache.get(cacheKey)
			const now = Date.now()
			if (cached && now < cached.expiresAtMs - 30_000) {
				return cached.token
			}

			const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
			const body = buildMultipartBody(boundary, {
				client_key: clientKey,
				client_secret: clientSecret,
				email,
			})

			const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v2/generate/token`, {
				method: "POST",
				headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
				body,
			})
			const raw = await res.text()
			let json: unknown
			try {
				json = JSON.parse(raw) as Record<string, unknown>
			} catch {
				throw new Error(`DC token non-JSON (${res.status}): ${raw.slice(0, 240)}`)
			}
			if (!res.ok) {
				this.log.warn(`DC token failed for ${email}: ${res.status} ${raw.slice(0, 200)}`)
				continue
			}
			const data = json as { data?: { token?: string }; token?: string }
			const tokenStr = data.data?.token ?? data.token
			if (!tokenStr) {
				this.log.warn(`DC token missing in response for ${email}`)
				continue
			}

			const expMs = parseJwtExpMs(tokenStr) ?? now + 300_000
			this.tokenCache.set(cacheKey, { token: tokenStr, expiresAtMs: expMs })
			return tokenStr
		}

		throw new Error("Could not obtain DOCONCHAIN token for configured emails")
	}

	async createProjectFromPdf(args: {
		token: string
		pdf: Buffer
		filename: string
		documentStampJson: string
		userListJson?: string
	}): Promise<{ uuid: string }> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || !this.isConfigured() || args.token.startsWith("mock_dc_token_")) {
			return { uuid: randomUUID() }
		}

		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const fields: Record<string, string> = {
			document_stamp: args.documentStampJson,
			user_list_editable: "true",
			creator_as_viewer: "false",
		}
		if (args.userListJson) fields.user_list = args.userListJson

		const body = buildMultipartBody(boundary, fields, {
			file: { filename: args.filename, contentType: "application/pdf", data: args.pdf },
		})

		const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v2/projects?user_type=ENTERPRISE_API`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${args.token}`,
				"Content-Type": `multipart/form-data; boundary=${boundary}`,
			},
			body,
		})
		const raw = await res.text()
		let json: unknown
		try {
			json = JSON.parse(raw) as Record<string, unknown>
		} catch {
			throw new Error(`DC create project non-JSON (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (!res.ok) {
			throw new Error(`DC create project ${res.status}: ${raw.slice(0, 400)}`)
		}
		const root = json as { data?: Record<string, unknown> }
		const data = (root.data ?? json) as Record<string, unknown>
		const uuid = (data.uuid ?? data.project_uuid ?? data.id) as string | undefined
		if (!uuid) throw new Error(`DC create project missing uuid: ${JSON.stringify(json).slice(0, 300)}`)
		return { uuid }
	}

	async addSigner(args: {
		token: string
		projectUuid: string
		email: string
		firstName: string
		lastName: string
		sequence: number
	}): Promise<void> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) return

		const payload = JSON.stringify({
			email: args.email,
			first_name: args.firstName,
			last_name: args.lastName,
			type: "GUEST",
			signer_role: "Signer",
			sequence: args.sequence,
		})

		const res = await fetch(
			`${baseUrl.replace(/\/$/, "")}/projects/${args.projectUuid}/signers?user_type=ENTERPRISE_API`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${args.token}`,
				},
				body: payload,
			}
		)
		if (res.status === 409) return
		const raw = await res.text()
		if (!res.ok && !raw.toLowerCase().includes("already")) {
			throw new Error(`DC add signer ${res.status}: ${raw.slice(0, 400)}`)
		}
	}

	/**
	 * Returns the short plotter link only — never follows redirects (legacy DC TTL sensitivity).
	 */
	async getPlotLink(args: { token: string; projectUuid: string }): Promise<string> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) {
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/plot-mock/${args.projectUuid}`
		}

		const res = await fetch(
			`${baseUrl.replace(/\/$/, "")}/api/v2/projects/${args.projectUuid}/link?user_type=ENTERPRISE_API`,
			{
				method: "POST",
				headers: { Authorization: `Bearer ${args.token}`, Accept: "application/json" },
			}
		)
		const raw = await res.text()
		let json: unknown
		try {
			json = JSON.parse(raw) as Record<string, unknown>
		} catch {
			throw new Error(`DC plot link non-JSON (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (!res.ok) {
			throw new Error(`DC plot link ${res.status}: ${raw.slice(0, 400)}`)
		}
		const root = json as {
			data?: { link?: string; url?: string }
			message?: { link?: string }
			link?: string
			url?: string
		}
		const link =
			root.data?.link ??
			root.message?.link ??
			root.link ??
			root.url ??
			root.data?.url
		if (!link) throw new Error(`DC plot link missing in response: ${JSON.stringify(json).slice(0, 300)}`)
		return link
	}

	async fetchVaultItemForProject(args: {
		token: string
		projectUuid: string
	}): Promise<{ vaultUuid: string; signedPdfUrl?: string } | null> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) return null

		for (let page = 1; page <= 5; page++) {
			const url = `${baseUrl.replace(/\/$/, "")}/vault/items?user_type=ENTERPRISE_API&per_page=50&page=${page}&user_items_only=no&api_integrated_projects_only=no`
			const res = await fetch(url, { headers: { Authorization: `Bearer ${args.token}` } })
			if (!res.ok) break
			const json = (await res.json()) as { data?: Array<Record<string, unknown>> }
			const items = json.data ?? []
			for (const item of items) {
				const pu =
					(item.project_uuid as string | undefined) ??
					(item.projectUuid as string | undefined) ??
					(item.doconchain_project_uuid as string | undefined)
				if (pu === args.projectUuid) {
					const vaultUuid = (item.uuid as string) ?? ""
					const signedPdfUrl =
						(item.signed_pdf_url as string | undefined) ??
						(item.signedPdfUrl as string | undefined) ??
						(item.download_url as string | undefined)
					return { vaultUuid, signedPdfUrl }
				}
			}
		}
		return null
	}
}
