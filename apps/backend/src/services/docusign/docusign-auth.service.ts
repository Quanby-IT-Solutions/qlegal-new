import { Injectable, Logger, type OnModuleInit } from "@nestjs/common"
import { readFileSync } from "node:fs"
import docusign from "docusign-esign"

import { docusignConfigured, docusignPrivateKeySource, env } from "@/config/env.config"

type CachedToken = {
	accessToken: string
	expiresAtMs: number
	accountId: string
	basePath: string
}

@Injectable()
export class DocusignAuthService implements OnModuleInit {
	private readonly log = new Logger(DocusignAuthService.name)
	private cache: CachedToken | null = null

	/**
	 * Say at boot which key the JWT mint will use. A key problem that only shows up on the
	 * notary's first "Initiate Signing" costs a support round trip to diagnose.
	 */
	onModuleInit(): void {
		const provider = env.DOCUMENT_SIGNING_PROVIDER
		const source = docusignPrivateKeySource()
		if (source.unusablePath) {
			this.log.warn(
				`DOCUSIGN_PRIVATE_KEY_PATH is set but unreadable (${source.unusablePath}) — ignoring it and using ${source.kind === "inline" ? "DOCUSIGN_PRIVATE_KEY instead" : "no key at all"}. Unset the stale path in this environment.`
			)
		}
		if (provider !== "docusign") {
			this.log.log(`DOCUMENT_SIGNING_PROVIDER=${provider}; DocuSign live signing is off`)
			return
		}
		if (!docusignConfigured()) {
			this.log.error(
				`DOCUMENT_SIGNING_PROVIDER=docusign but DocuSign is not configured (key=${source.kind}) — live signing falls back to DocOnChain`
			)
			return
		}
		this.log.log(`DocuSign live signing enabled (JWT key from ${source.kind})`)
	}

	isConfigured(): boolean {
		return docusignConfigured()
	}

	consentUrl(): string {
		const clientId = env.DOCUSIGN_INTEGRATION_KEY?.trim() ?? ""
		const oauthHost = env.DOCUSIGN_OAUTH_BASE_PATH.replace(/^https?:\/\//, "").replace(/\/$/, "")
		const scopes = encodeURIComponent("signature impersonation")
		const redirectUri = encodeURIComponent("https://developers.docusign.com/platform/auth/consent")
		return `https://${oauthHost}/oauth/auth?response_type=code&scope=${scopes}&client_id=${clientId}&redirect_uri=${redirectUri}`
	}

	async getApiClient(): Promise<{ apiClient: any; accountId: string }> {
		const session = await this.getSession()
		const apiClient = new docusign.ApiClient()
		apiClient.setBasePath(session.basePath)
		apiClient.addDefaultHeader("Authorization", `Bearer ${session.accessToken}`)
		return { apiClient, accountId: session.accountId }
	}

	private async getSession(): Promise<CachedToken> {
		if (!this.isConfigured()) {
			throw new Error("DocuSign is not configured")
		}

		const now = Date.now()
		if (this.cache && this.cache.expiresAtMs > now + 60_000) {
			return this.cache
		}

		const integrationKey = env.DOCUSIGN_INTEGRATION_KEY!.trim()
		const userId = env.DOCUSIGN_USER_ID!.trim()
		const oauthHost = env.DOCUSIGN_OAUTH_BASE_PATH.replace(/^https?:\/\//, "").replace(/\/$/, "")
		const rsaKey = this.loadPrivateKey()

		const apiClient = new docusign.ApiClient()
		apiClient.setOAuthBasePath(oauthHost)

		const jwtLifeSec = 60 * 60
		let tokenResponse: { body: { access_token: string; expires_in?: number } }
		try {
			tokenResponse = await apiClient.requestJWTUserToken(
				integrationKey,
				userId,
				["signature", "impersonation"],
				rsaKey,
				jwtLifeSec
			)
		} catch (e) {
			const body =
				(e as { response?: { body?: { error?: string }; data?: { error?: string } } })?.response
					?.body ?? (e as { response?: { data?: { error?: string } } })?.response?.data
			if (body?.error === "consent_required") {
				const url = this.consentUrl()
				this.log.error(`DocuSign JWT consent required. Open once: ${url}`)
				throw new Error(
					`DocuSign consent required. Open this URL while logged into your developer account, Accept, then retry: ${url}`
				)
			}
			throw e instanceof Error ? e : new Error(String(e))
		}

		const accessToken = tokenResponse.body.access_token
		const expiresInSec = tokenResponse.body.expires_in ?? jwtLifeSec
		const userInfo = await apiClient.getUserInfo(accessToken)
		const accounts = (userInfo.accounts ?? []) as Array<{
			accountId?: string
			baseUri?: string
			isDefault?: string
		}>
		const configuredAccountId = env.DOCUSIGN_ACCOUNT_ID?.trim()
		const account =
			(configuredAccountId ? accounts.find(a => a.accountId === configuredAccountId) : undefined) ??
			accounts.find(a => a.isDefault === "true") ??
			accounts[0]

		if (!account?.accountId || !account.baseUri) {
			throw new Error("DocuSign userInfo did not return an API account")
		}

		this.cache = {
			accessToken,
			expiresAtMs: now + expiresInSec * 1000,
			accountId: account.accountId,
			basePath: `${account.baseUri.replace(/\/$/, "")}/restapi`,
		}
		this.log.debug(`DocuSign JWT ok account=…${account.accountId.slice(-8)}`)
		return this.cache
	}

	private loadPrivateKey(): Buffer {
		const keyPath = env.DOCUSIGN_PRIVATE_KEY_PATH?.trim()
		const pem = env.DOCUSIGN_PRIVATE_KEY?.trim()
		// Re-check the file here rather than trusting the boot-time probe: the path may have been
		// readable at startup and gone by now, and either way the inline PEM is a usable answer.
		if (keyPath && docusignPrivateKeySource().kind === "path") {
			try {
				return readFileSync(keyPath)
			} catch (err) {
				if (!pem) throw err
				this.log.warn(
					`DOCUSIGN_PRIVATE_KEY_PATH unreadable (${keyPath}): ${err instanceof Error ? err.message : String(err)} — using DOCUSIGN_PRIVATE_KEY`
				)
			}
		}
		if (!pem) {
			throw new Error(
				keyPath
					? `DOCUSIGN_PRIVATE_KEY_PATH points at a file this host cannot read (${keyPath}) and DOCUSIGN_PRIVATE_KEY is unset. Unset the stale path or supply the PEM inline.`
					: "DOCUSIGN_PRIVATE_KEY_PATH or DOCUSIGN_PRIVATE_KEY is required"
			)
		}
		return Buffer.from(pem.replace(/\\n/g, "\n"), "utf8")
	}
}
