import { Injectable, Logger } from "@nestjs/common"
import docusign from "docusign-esign"

import { loadDocusignPrivateKeyPem } from "@/common/security/docusign-private-key"
import { docusignConfigured, env } from "@/config/env.config"

type CachedToken = {
	accessToken: string
	expiresAtMs: number
	accountId: string
	basePath: string
}

@Injectable()
export class DocusignAuthService {
	private readonly log = new Logger(DocusignAuthService.name)
	private cache: CachedToken | null = null
	private privateKeyPem: string | null = null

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

	/**
	 * Token, base path and account for calls that must bypass the SDK.
	 *
	 * The SDK decodes some binary responses as text, which destroys them
	 * irrecoverably (see lib/image-data-url.ts). Endpoints returning images are
	 * fetched directly instead, and need these three values.
	 *
	 * The access token must never be logged.
	 */
	async getRestContext(): Promise<{ accessToken: string; basePath: string; accountId: string }> {
		const session = await this.getSession()
		return {
			accessToken: session.accessToken,
			basePath: session.basePath,
			accountId: session.accountId,
		}
	}

	async getApiClient(): Promise<{ apiClient: any; accountId: string }> {
		const session = await this.getSession()
		const apiClient = new docusign.ApiClient()
		apiClient.setBasePath(session.basePath)
		// **The SDK ships a 60s default and this never set it** — see DOCUSIGN_TIMEOUT_MS.
		// An envelope create carries the whole PDF in one body, so the minute was spent on
		// the upload rather than on DocuSign thinking.
		apiClient.timeout = env.DOCUSIGN_TIMEOUT_MS
		apiClient.addDefaultHeader("Authorization", `Bearer ${session.accessToken}`)
		return { apiClient, accountId: session.accountId }
	}

	private async getSession(): Promise<CachedToken> {
		// Every DocuSign API call reaches the network through here, so this is the one
		// place that can make the provider switch total. `isConfigured()` only asks
		// whether the credentials work, and they keep working after the switch — so a
		// call site that forgets its `usesDocusignForLiveSigning()` gate would sign
		// through DocuSign silently while the rest of the flow builds DocOnChain
		// artifacts for the same document. Refusing the token turns that into a loud
		// failure naming the setting, instead of a half-DocuSign document nobody
		// notices until the notarized PDF is wrong.
		if (env.DOCUMENT_SIGNING_PROVIDER !== "docusign") {
			throw new Error(
				`DOCUMENT_SIGNING_PROVIDER=${env.DOCUMENT_SIGNING_PROVIDER}, so DocuSign must not be ` +
					`called. Set DOCUMENT_SIGNING_PROVIDER=docusign to use it.`
			)
		}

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
		// The JWT grant is small, but it is on the same critical path: a token request that
		// hangs strands every signing call behind it.
		apiClient.timeout = env.DOCUSIGN_TIMEOUT_MS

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

	/**
	 * Resolved once and held for the process lifetime — a token mint every hour
	 * must not re-read the key file (CFG-1 technical notes). Resolution and
	 * parsing are shared with the boot-time env validation so the two agree.
	 */
	private loadPrivateKey(): Buffer {
		if (!this.privateKeyPem) {
			this.privateKeyPem = loadDocusignPrivateKeyPem({
				privateKeyPath: env.DOCUSIGN_PRIVATE_KEY_PATH,
				privateKey: env.DOCUSIGN_PRIVATE_KEY,
			})
		}
		return Buffer.from(this.privateKeyPem, "utf8")
	}
}
