import { Injectable, Logger } from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import type { Response as ExpressResponse } from "express"

import { doconchainDevMockOnFailure, doconchainOrgEmailFallback, env } from "@/config/env.config"
import { assertDoconchainUploadablePdf } from "@/utils/assert-doconchain-uploadable-pdf"
import { describeDoconchainStampQuanbyUrl } from "@/utils/build-doconchain-document-stamp"
import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"
import {
	isAcceptableSealedNotarizedPdf,
	looksLikePdfStrictlyMissingDoconchainNotarialSeal,
	pdfHasBlankNotarialTemplateLines,
	pdfHasDoconchainNotarialSeal,
	pdfHasDoconchainSealedExportEvidence,
	pdfHasQlegalFooterWithoutDoconchainSeal,
	pdfLooksLikeDoconchainCertificateOfCompletion,
} from "@/utils/doconchain-sealed-pdf-heuristic"

import {
	isDoconchainTokenUpstreamOutage,
	shouldRetryDoconchainGenerateTokenWithJson,
} from "./doconchain-generate-token-retry.js"
import { parseDoconchainUserUuidFromToken } from "./doconchain-jwt.util.js"
import {
	buildDoconchainCreateProjectMultipart,
	buildDoconchainMultipartBody,
	DOCONCHAIN_UPLOAD_FILENAME,
} from "./doconchain-multipart.js"
import { isDoconchainParentOrgMemberRow } from "./doconchain-parent-org-membership.js"
import {
	isDoconchainProjectCompleted,
	parseDoconchainProjectDetailsBody,
	type DoconchainProjectDetailsSnapshot,
} from "./doconchain-project-details.js"
import {
	extractDoconchainDocumentCode,
	extractHttpsUrlFromPassportPayload,
	extractPdfBufferFromDoconchainPayload,
	isDoconchainVerifySuccessStatus,
	parseDoconchainVerifyEnvelope,
} from "./doconchain-vault-document-code.js"
import {
	parseDoconchainPassportCertificateUrl,
	parseDoconchainVerificationDetails,
	type DoconchainVerificationDetails,
} from "./doconchain-verification-details.js"
import {
	invalidatePersistedDoconchainApiTokensForEmail,
	loadPersistedDoconchainApiToken,
	persistDoconchainApiToken,
} from "./lib/doconchain-api-token-store.js"
import {
	isDoconchainCreateProjectUuidShape,
	isDoconchainVaultItemUuidShape,
	shouldSkipDoconchainProjectHttp,
} from "./lib/doconchain-project-uuid-shape.js"
import {
	DoconchainEmailInForeignOrganizationError,
	isDoconchainExistingOrganizationEmailError,
} from "./lib/is-doconchain-existing-org-email-error.js"
import {
	collectMemberListCandidates,
	collectMemberRows,
	isNumericDoconchainId,
	matchLiveSubOrganization,
	paginatorLastPage,
	pickDoconchainMemberId,
	pickNumericDoconchainId,
	preferNumericDoconchainIds,
	resolveNumericOrganizationId,
} from "./lib/numeric-org-id.js"
import {
	resolveDoconchainApiCredentialsForEmail,
	resolveDoconchainApiCredentialsForSubOrganization,
} from "./lib/resolve-doconchain-api-credentials.js"
import {
	deleteNotarizedPdfBytesCache,
	readNotarizedPdfBytesCache,
	writeNotarizedPdfBytesCache,
} from "./notarized-pdf-bytes-cache.js"

export type { DoconchainProjectDetailsSnapshot } from "./doconchain-project-details.js"
export {
	DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE,
	DOCONCHAIN_SIGNATURE_NOT_FINISHED_MESSAGE,
	isDoconchainEnvelopeDeclined,
	isDoconchainProjectCompleted,
	isDoconchainProjectDeclined,
	isDoconchainSignerDeclined,
	isDoconchainSignerFinished,
	resolvePreSignedNotarySignedAt,
} from "./doconchain-project-details.js"

export type DoconchainSubOrganization = {
	id: string
	uuid: string
	name: string
	address: string | null
	type: string | null
	status: string | null
	photoUrl: string | null
	totalCredits: number | null
	remainingCredits: number | null
	createdAt: string | null
	updatedAt: string | null
	clientId: string | null
	clientKey: string | null
	clientSecret: string | null
}

interface TokenCacheEntry {
	token: string
	expiresAtMs: number
}

export type DoconchainUrlLogSummary = {
	url: string
	host: string
	path: string
	isShort: boolean
	hasApiTrue: boolean
	hasToken: boolean
	userType: string | null
	signerRole: string | null
	status: string | null
}

export function describeDoconchainUrlForLog(link: string): DoconchainUrlLogSummary {
	try {
		const u = new URL(link)
		const hasApiTrue = u.searchParams.get("api") === "true"
		const hasToken =
			u.searchParams.has("token") ||
			u.searchParams.has("api_token") ||
			u.searchParams.has("apiToken")
		const userType = u.searchParams.get("user_type")
		const signerRole = u.searchParams.get("signer_role")
		const status = u.searchParams.get("status")

		u.searchParams.delete("token")
		u.searchParams.delete("api_token")
		u.searchParams.delete("apiToken")

		return {
			url: u.toString(),
			host: u.hostname,
			path: u.pathname,
			isShort: u.hostname === "link.doconchain.com",
			hasApiTrue,
			hasToken,
			userType,
			signerRole,
			status,
		}
	} catch {
		return {
			url: "(invalid url)",
			host: "(invalid)",
			path: "(invalid)",
			isShort: false,
			hasApiTrue: false,
			hasToken: false,
			userType: null,
			signerRole: null,
			status: null,
		}
	}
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

/**
 * When DocOnChain returns a non-JWT / opaque bearer, reuse for ~6 months (DocOnChain
 * `api_tokens.expires_at`). Each `/generate/token` call revokes the previous row
 * (SESSION ENDED / revoked `api_token` on open plot links).
 */
const DOCONCHAIN_OPAQUE_TOKEN_CACHE_TTL_MS = 180 * 24 * 60 * 60 * 1000
/** After Cloudflare/DocOnChain 5xx on /generate/token, fail-fast for this long (no remint stampede). */
const DOCONCHAIN_TOKEN_OUTAGE_COOLDOWN_MS = 30_000
/** DocOnChain can issue sub-org client credentials a few seconds after create returns. */
const SUB_ORG_CREDENTIAL_RECOVERY_DELAYS_MS = [0, 1500, 3000, 5000]

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Outcome of DocOnChain vault / sealed-PDF resolution (registry + operators).
 * On success, `doconchainProjectUuid` is always the **create-project** id (`POST /api/v2/projects` → `data.uuid`), i.e. what you persist as `quicksign_projects.doconchainProjectUuid` — never the vault list row’s own `uuid`.
 */
type DcDownloadProbeEntry = { status: number; method: string; url: string; snippet: string }

/** Last failing vault/project download probe; split so logs show host-root vs `/api/v2` mounts separately. */
type DcDownloadProbeDiag = {
	last?: DcDownloadProbeEntry
	lastHostMount?: DcDownloadProbeEntry
	lastApiV2Mount?: DcDownloadProbeEntry
}

export type DoconchainVaultPdfOutcome =
	| { outcome: "ok"; signedPdfUrl: string; doconchainProjectUuid: string }
	| { outcome: "unauthorized"; httpStatus: number; detail: string }
	| { outcome: "still_sealing"; detail: string }
	| { outcome: "stored_uuid_mismatches_vault_project"; detail: string }
	| { outcome: "ready_but_no_download_url"; detail: string; keySample: string }
	| { outcome: "vault_item_not_found"; detail: string }

/** DocOnChain “Get Projects In Vault”: `GET /vault/items` with these query params (see DC API docs). */
const VAULT_LIST_PER_PAGE = 50
const VAULT_LIST_MAX_PAGES = 20
/** Same value as `VAULT_LIST_MAX_PAGES`; used with `Math.min(..., VAULT_LIST_MAX_PAGES)` for vault list remap scans. */
const VAULT_LIST_PROJECT_UUID_LOOKUP_MAX_PAGES = VAULT_LIST_MAX_PAGES
/** Vault list pages for in-meeting notarized PDF (balance latency vs finding sealed row). */
const MEETING_VAULT_LIST_MAX_PAGES = 3
/** In-memory cache TTL when a sealed URL was found (meeting polls / page refresh). */
const MEETING_NOTARIZED_PDF_CACHE_TTL_MS = 90_000
/** Skip full vault list scan for this long after a failed/throttled attempt (per project). */
const MEETING_VAULT_RETRY_COOLDOWN_MS = 60_000
/** Short TTL for `GET /my/projects/{uuid}` — meeting + QuickSign polls overlap heavily. */
const PROJECT_DETAILS_CACHE_MS = 10_000
/**
 * After `/my/projects` + `/api/v2/projects` all miss (404 / E_ROUTE_NOT_FOUND), skip reminting
 * HTTP for this long so UI polls cannot stampede DocOnChain with a bad stored id.
 */
const PROJECT_GET_MISS_COOLDOWN_MS = 10 * 60_000
/** When vault metadata probe is negative, do not re-page vault list for this long. */
const VAULT_PUBLISH_PROBE_COOLDOWN_MS = 45_000
const VAULT_LIST_ROW_CACHE_MS = 30 * 60_000
/**
 * Admin sub-org UI hits parent org + list + types together. Cache + in-flight coalesce so
 * remounts / focus / concurrent queries cannot stampede DocOnChain organizations/credits/types.
 */
const ADMIN_ORG_OVERVIEW_CACHE_MS = 5 * 60_000
/** Parent-org roster from GET /organization/members — coalesce pagination bursts. */
const ORGANIZATION_MEMBER_ROWS_CACHE_MS = 5 * 60_000
const ORGANIZATION_MEMBER_ROSTER_MAX_PAGES = 200
/** Resolved parent-org membership for auto-join skip (GET /profile/me). */
const PARENT_ORG_MEMBERSHIP_CACHE_MS = 24 * 60 * 60_000
/** Brief backoff when roster lookup fails so retries are not immediate stampedes. */
const PARENT_ORG_MEMBERSHIP_UNKNOWN_CACHE_MS = 2 * 60_000
/** Email search hit on GET /organization/members?search=… */
const ORGANIZATION_MEMBER_SEARCH_FOUND_CACHE_MS = 5 * 60_000
/** Negative search — short so post-join roster lag can still resolve. */
const ORGANIZATION_MEMBER_SEARCH_MISS_CACHE_MS = 60_000

type MeetingNotarizedPdfCacheEntry = {
	url: string | null
	expiresAt: number
	lastVaultAttemptAt: number
}

/**
 * DocOnChain `data.files[].type` priority for **notarized / sealed** PDF (matches legacy quanby `main.py`).
 * `Document Completed` is the post-notarial seal; generic `url` / `file-reference-*-BXQ` are often sign-only.
 */
const DC_NOTARIZED_FILE_TYPE_PRIORITY = ["Document Completed", "Document Certification"] as const

/** Broader pick order when only a source/interim copy exists (not for `notarizedDocumentUrl`). */
const DC_GENERAL_FILE_TYPE_PRIORITY = [
	"Document Completed",
	"Document Certification",
	"Original With Signature And QR",
	"Original",
] as const

/** Vault completed rows: only notarized file types — never `Original With Signature` (sign-only interim). */
const DC_VAULT_COMPLETED_FILE_TYPE_PRIORITY = [
	"Document Completed",
	"Document Certification",
] as const

@Injectable()
export class DoconchainAdapterService {
	private readonly log = new Logger(DoconchainAdapterService.name)
	private sensitiveLoggingProductionWarningEmitted = false
	private readonly tokenCache = new Map<string, TokenCacheEntry>()
	/** Do not call /generate/token for this email until this timestamp (DocOnChain 429 cooldown). */
	private readonly tokenRateLimitUntil = new Map<string, number>()
	/** Fail-fast after DocOnChain/Cloudflare 5xx so concurrent callers do not each wait for another 504. */
	private readonly tokenOutageUntil = new Map<string, number>()
	/** Coalesce concurrent /generate/token mints for the same email+client. */
	private readonly tokenMintInflight = new Map<
		string,
		Promise<{ token: string } | { failure: string }>
	>()
	/**
	 * Coalesce Initiate All multi-doc remints for the same ENP (one mint per signing session start).
	 * Keyed by lowercased email → last remint timestamp.
	 */
	private readonly signingSessionRemintAtByEmail = new Map<string, number>()
	private static readonly SIGNING_SESSION_REMINT_COALESCE_MS = 90_000
	private readonly meetingNotarizedPdfCache = new Map<string, MeetingNotarizedPdfCacheEntry>()
	/** Throttle repeated vault diagnostic lines (same key, 60s). */
	private readonly vaultDiagLogAt = new Map<string, number>()
	private readonly projectDetailsCache = new Map<
		string,
		{ expiresAt: number; details: DoconchainProjectDetailsSnapshot | null }
	>()
	/** Do not call DocOnChain project GET routes until this timestamp (per create-project id). */
	private readonly projectGetMissUntil = new Map<string, number>()
	private readonly vaultPublishProbeCache = new Map<string, { until: number; published: boolean }>()
	/** Create-project id → vault list row (the row `uuid` never changes once vaulted). */
	private readonly vaultListRowCache = new Map<
		string,
		{ until: number; hit: { listRowUuid: string; row: Record<string, unknown> } }
	>()
	private parentOrganizationOverviewCache: {
		expiresAt: number
		value: Awaited<ReturnType<DoconchainAdapterService["fetchParentOrganizationOverview"]>>
	} | null = null
	private subOrganizationsCache: {
		expiresAt: number
		value: DoconchainSubOrganization[]
	} | null = null
	private subOrganizationTypesCache: {
		expiresAt: number
		value: Awaited<ReturnType<DoconchainAdapterService["fetchSubOrganizationTypes"]>>
	} | null = null
	private parentOrganizationOverviewInflight: Promise<
		Awaited<ReturnType<DoconchainAdapterService["fetchParentOrganizationOverview"]>>
	> | null = null
	private subOrganizationsInflight: Promise<DoconchainSubOrganization[]> | null = null
	private subOrganizationTypesInflight: Promise<
		Awaited<ReturnType<DoconchainAdapterService["fetchSubOrganizationTypes"]>>
	> | null = null
	private readonly organizationMemberRowsCache = new Map<
		string,
		{ expiresAt: number; rows: Array<Record<string, unknown>> }
	>()
	private readonly organizationMemberRowsInflight = new Map<
		string,
		Promise<Array<Record<string, unknown>>>
	>()
	private readonly parentOrgMembershipCache = new Map<
		string,
		{ expiresAt: number; value: boolean | "unknown" }
	>()
	private readonly organizationMemberSearchCache = new Map<
		string,
		{ expiresAt: number; row: Record<string, unknown> | null }
	>()
	private sensitiveLoggingWarned = false

	/** Drop admin org/credits/sub-org list caches after create, transfer, delete, or invite. */
	invalidateAdminOrganizationCaches(): void {
		this.parentOrganizationOverviewCache = null
		this.subOrganizationsCache = null
		this.subOrganizationTypesCache = null
		this.parentOrganizationOverviewInflight = null
		this.subOrganizationsInflight = null
		this.subOrganizationTypesInflight = null
		this.invalidateOrganizationMemberCaches()
	}

	/** Drop GET /organization/members caches after join, move, or roster mutation. */
	invalidateOrganizationMemberCaches(email?: string): void {
		this.organizationMemberRowsCache.clear()
		this.organizationMemberRowsInflight.clear()
		if (email) {
			const normalized = email.trim().toLowerCase()
			if (normalized) {
				this.parentOrgMembershipCache.delete(normalized)
				this.organizationMemberSearchCache.delete(normalized)
			}
			return
		}
		this.parentOrgMembershipCache.clear()
		this.organizationMemberSearchCache.clear()
	}

	isSensitiveLoggingEnabled(): boolean {
		if (env.DOCONCHAIN_LOG_SENSITIVE !== "true") return false
		if (env.NODE_ENV === "production") {
			if (!this.sensitiveLoggingWarned) {
				this.sensitiveLoggingWarned = true
				this.log.warn(
					"DOCONCHAIN_LOG_SENSITIVE=true is set in production; refusing to log sensitive DocOnChain values."
				)
			}
			return false
		}
		return true
	}

	private logDcVerbose(message: string): void {
		if (env.DOCONCHAIN_VERBOSE_LOGS === "true") {
			this.log.debug(message)
		}
	}

	private payloadKeysForLog(json: unknown): string {
		if (!json || typeof json !== "object") return "none"
		const root = json as Record<string, unknown>
		const top = Object.keys(root).slice(0, 12)
		const data =
			root.data && typeof root.data === "object" ? Object.keys(root.data).slice(0, 12) : []
		const message =
			root.message && typeof root.message === "object" ? Object.keys(root.message).slice(0, 12) : []
		return [
			`top=[${top.join(",") || "none"}]`,
			data.length ? `data=[${data.join(",")}]` : null,
			message.length ? `message=[${message.join(",")}]` : null,
		]
			.filter(Boolean)
			.join(" ")
	}

	private logVaultDiagOnce(key: string, message: string, level: "debug" | "warn" = "debug"): void {
		const now = Date.now()
		const last = this.vaultDiagLogAt.get(key) ?? 0
		if (now - last < 60_000) return
		this.vaultDiagLogAt.set(key, now)
		if (level === "warn") {
			this.log.warn(message)
			return
		}
		this.logDcVerbose(message)
	}

	private formatBearerForLogs(token: string): string {
		const t = token.trim()
		if (this.isSensitiveLoggingEnabled()) return t
		if (t.length <= 18) return `${t.slice(0, 4)}…`
		return `${t.slice(0, 10)}…${t.slice(-8)}`
	}

	isConfigured(): boolean {
		return Boolean(
			env.DOCONCHAIN_API_URL && env.DOCONCHAIN_CLIENT_KEY && env.DOCONCHAIN_CLIENT_SECRET
		)
	}

	/**
	 * Drop the in-process + persisted JWT for this email so the next {@link getAccessToken}
	 * calls `POST /api/v2/generate/token`.
	 *
	 * **Only call on real 401 / unauthorized responses.** DocOnChain revokes the previous
	 * `api_tokens` row when a new token is minted for the same client/user, which ends any
	 * open plot/sign browser session with "SESSION ENDED". Do not clear the cache on every
	 * plot/sign/link mint — reuse one JWT per user until near expiry.
	 */
	async clearTokenCacheForEmail(email: string): Promise<void> {
		const prefix = email.toLowerCase().trim()
		if (!prefix) return
		let removed = 0
		for (const key of this.tokenCache.keys()) {
			if (key === prefix || key.startsWith(`${prefix}::`)) {
				this.tokenCache.delete(key)
				removed++
			}
		}
		for (const key of this.tokenRateLimitUntil.keys()) {
			if (key === prefix || key.startsWith(`${prefix}::`)) this.tokenRateLimitUntil.delete(key)
		}
		for (const key of this.tokenOutageUntil.keys()) {
			if (key === prefix || key.startsWith(`${prefix}::`)) this.tokenOutageUntil.delete(key)
		}
		await invalidatePersistedDoconchainApiTokensForEmail(prefix)
		this.logTokenDecision(
			`DC token cache cleared email=${email} memoryEntries=${removed} (next getAccessToken remints and can SESSION-END open tabs)`,
			"warn"
		)
	}

	private sleepMs(ms: number): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, ms))
	}

	private parseDoconchainRetryAfterMs(status: number, json: unknown): number {
		if (status !== 429) return 10_000
		if (json && typeof json === "object") {
			const root = json as { errors?: { retryAfter?: number }[]; retryAfter?: number }
			const fromError = root.errors?.[0]?.retryAfter
			if (typeof fromError === "number" && fromError > 0) {
				return Math.min(Math.ceil(fromError * 1000), 60_000)
			}
			if (typeof root.retryAfter === "number" && root.retryAfter > 0) {
				return Math.min(Math.ceil(root.retryAfter * 1000), 60_000)
			}
		}
		return 10_000
	}

	private async requestGenerateToken(
		endpoint: string,
		clientKey: string,
		clientSecret: string,
		email: string
	): Promise<
		| { ok: true; token: string; userId: string | null; json: unknown }
		| { ok: false; status: number; raw: string; json: unknown | null }
	> {
		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const multipartBody = buildDoconchainMultipartBody(boundary, {
			client_key: clientKey,
			client_secret: clientSecret,
			email,
		})

		let res = await fetch(endpoint, {
			method: "POST",
			headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
			body: multipartBody,
		})
		let raw = await res.text()
		let json: unknown | null = null
		try {
			json = JSON.parse(raw) as Record<string, unknown>
		} catch {
			json = null
		}

		if (res.status === 429) {
			return { ok: false, status: 429, raw, json }
		}

		if (!res.ok) {
			// Do not double-fetch on 5xx/504 — Cloudflare gateway timeouts already take ~15–30s each.
			if (!shouldRetryDoconchainGenerateTokenWithJson(res.status)) {
				return { ok: false, status: res.status, raw, json }
			}
			res = await fetch(endpoint, {
				method: "POST",
				headers: { "Content-Type": "application/json", "Accept": "application/json" },
				body: JSON.stringify({
					client_key: clientKey,
					client_secret: clientSecret,
					email,
				}),
			})
			raw = await res.text()
			try {
				json = JSON.parse(raw) as Record<string, unknown>
			} catch {
				json = null
			}
			if (res.status === 429) {
				return { ok: false, status: 429, raw, json }
			}
			if (!res.ok) {
				return { ok: false, status: res.status, raw, json }
			}
		}

		if (!json || typeof json !== "object") {
			return { ok: false, status: res.status, raw, json }
		}

		const data = json as { data?: { token?: string }; token?: string }
		const tokenStr = data.data?.token ?? data.token
		if (!tokenStr) {
			return { ok: false, status: res.status, raw, json }
		}
		const identities = this.extractGenerateTokenIdentities(json)
		return {
			ok: true,
			token: tokenStr,
			userId: identities.userId,
			json,
		}
	}

	private tokenCacheKey(email: string, clientKey: string): string {
		const keyFingerprint = createHash("sha256").update(clientKey).digest("hex").slice(0, 16)
		return `${email.toLowerCase()}::${keyFingerprint}`
	}

	/**
	 * Dual Nest Logger + console so `pnpm dev:backend` terminals show token reuse/remint decisions.
	 * Do not log full bearers here — use {@link formatBearerForLogs} when needed.
	 */
	private logTokenDecision(message: string, level: "log" | "warn" = "log"): void {
		if (level === "warn") {
			this.log.warn(message)
		} else {
			this.log.log(message)
		}
		// eslint-disable-next-line no-console -- intentional dual logging for DC token reuse debugging
		console.log(`[DocOnChainToken] ${message}`)
	}

	private cachedTokenStillValid(
		cached: TokenCacheEntry | undefined,
		now: number,
		opts: { rateLimited: boolean }
	): cached is TokenCacheEntry {
		if (!cached || now >= cached.expiresAtMs) return false
		if (opts.rateLimited) return true
		return now < cached.expiresAtMs - 30_000
	}

	/**
	 * `POST /api/v2/auth/verify?user_type=ENTERPRISE_API` — confirm a persisted Bearer is still
	 * accepted by DocOnChain before reuse. Reminting without this would revoke a still-valid token.
	 *
	 * - `valid` — 2xx
	 * - `invalid` — 401 (remint)
	 * - `skipped` — missing invite code / mock token / network / non-401 errors (fail-open: keep token)
	 */
	private async verifyEnterpriseApiToken(token: string): Promise<"valid" | "invalid" | "skipped"> {
		const inviteCode = env.DOCONCHAIN_ORG_INVITE_CODE?.trim()
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!inviteCode || !baseUrl || token.startsWith("mock_dc_token_")) {
			this.logTokenDecision(
				`DC auth/verify skipped reason=${
					!inviteCode
						? "missing_DOCONCHAIN_ORG_INVITE_CODE"
						: !baseUrl
							? "missing_DOCONCHAIN_API_URL"
							: "mock_token"
				} token=${this.formatBearerForLogs(token)}`
			)
			return "skipped"
		}

		try {
			const res = await fetch(
				`${baseUrl.replace(/\/$/, "")}/api/v2/auth/verify?user_type=ENTERPRISE_API`,
				{
					method: "POST",
					headers: {
						"Authorization": `Bearer ${token}`,
						"Content-Type": "application/json",
						"Accept": "application/json",
					},
					body: JSON.stringify({ org_invite_code: inviteCode }),
				}
			)
			if (res.status === 401) {
				this.logTokenDecision(
					`DC auth/verify invalid (401) token=${this.formatBearerForLogs(token)}`,
					"warn"
				)
				return "invalid"
			}
			if (res.ok) {
				this.logTokenDecision(
					`DC auth/verify valid status=${res.status} token=${this.formatBearerForLogs(token)}`
				)
				return "valid"
			}
			const snippet = (await res.text()).slice(0, 160)
			this.logTokenDecision(
				`DC auth/verify unexpected status=${res.status} body=${snippet} (fail-open: reuse token)`,
				"warn"
			)
			return "skipped"
		} catch (err) {
			this.logTokenDecision(
				`DC auth/verify failed (fail-open: keeping cached token): ${
					err instanceof Error ? err.message : String(err)
				}`,
				"warn"
			)
			return "skipped"
		}
	}

	private async mintAndCacheTokenForEmail(
		email: string,
		baseUrl: string,
		clientKey: string,
		clientSecret: string
	): Promise<{ token: string } | { failure: string }> {
		const cacheKey = this.tokenCacheKey(email, clientKey)
		const inflight = this.tokenMintInflight.get(cacheKey)
		if (inflight) {
			this.logTokenDecision(`DC token mint coalesced (inflight) email=${email}`)
			return inflight
		}

		const work = this.mintAndCacheTokenForEmailUncoalesced(email, baseUrl, clientKey, clientSecret)
		this.tokenMintInflight.set(cacheKey, work)
		try {
			return await work
		} finally {
			if (this.tokenMintInflight.get(cacheKey) === work) {
				this.tokenMintInflight.delete(cacheKey)
			}
		}
	}

	private async mintAndCacheTokenForEmailUncoalesced(
		email: string,
		baseUrl: string,
		clientKey: string,
		clientSecret: string
	): Promise<{ token: string } | { failure: string }> {
		const cacheKey = this.tokenCacheKey(email, clientKey)
		const endpoint = `${baseUrl.replace(/\/$/, "")}/api/v2/generate/token`
		const now = Date.now()
		const outageUntil = this.tokenOutageUntil.get(cacheKey) ?? 0
		if (now < outageUntil) {
			const waitSec = Math.ceil((outageUntil - now) / 1000)
			return {
				failure: `${email}: DocOnChain /generate/token recently timed out or returned 5xx; retry in ~${waitSec}s`,
			}
		}
		const rateLimitUntil = this.tokenRateLimitUntil.get(cacheKey) ?? 0
		const rateLimited = now < rateLimitUntil
		const cached = this.tokenCache.get(cacheKey)

		if (this.cachedTokenStillValid(cached, now, { rateLimited })) {
			const expiresInSec = Math.max(0, Math.floor((cached.expiresAtMs - now) / 1000))
			this.logTokenDecision(
				`DC token memory cache hit email=${email} expiresInSec=${expiresInSec} token=${this.formatBearerForLogs(cached.token)}`
			)
			return { token: cached.token }
		}

		// Shared Postgres store — survive process restarts / multi-worker without reminting
		// (remint revokes prior DocOnChain api_tokens and kills open plot/sign tabs).
		if (!rateLimited) {
			const persisted = await loadPersistedDoconchainApiToken({ email, clientKey })
			if (persisted && this.cachedTokenStillValid(persisted, now, { rateLimited: false })) {
				const verify = await this.verifyEnterpriseApiToken(persisted.token)
				if (verify === "invalid") {
					this.logTokenDecision(
						`DC token DB cache rejected by auth/verify email=${email}; clearing and reminting`,
						"warn"
					)
					this.tokenCache.delete(cacheKey)
					await invalidatePersistedDoconchainApiTokensForEmail(email)
				} else {
					this.tokenCache.set(cacheKey, {
						token: persisted.token,
						expiresAtMs: persisted.expiresAtMs,
					})
					const expiresInSec = Math.max(0, Math.floor((persisted.expiresAtMs - now) / 1000))
					this.logTokenDecision(
						`DC token DB cache hit email=${email} verify=${verify} expiresInSec=${expiresInSec} token=${this.formatBearerForLogs(persisted.token)}`
					)
					return { token: persisted.token }
				}
			} else if (!persisted) {
				this.logTokenDecision(`DC token cache miss (no DB row) email=${email}; will mint`)
			} else {
				this.logTokenDecision(`DC token DB row expired email=${email}; will mint`, "warn")
			}
		}

		if (rateLimited && !cached) {
			const waitMs = Math.min(rateLimitUntil - now, 60_000)
			if (waitMs > 0) {
				this.logDcVerbose(`DC token waiting ${waitMs}ms for rate-limit cooldown (${email})`)
				await this.sleepMs(waitMs)
			}
		}

		for (let attempt = 0; attempt < 2; attempt++) {
			this.logTokenDecision(
				`DC token minting via /generate/token email=${email} attempt=${attempt + 1}`
			)
			const result = await this.requestGenerateToken(endpoint, clientKey, clientSecret, email)
			if (result.ok) {
				const jwtExp = parseJwtExpMs(result.token)
				const expMs = jwtExp ?? Date.now() + DOCONCHAIN_OPAQUE_TOKEN_CACHE_TTL_MS
				this.tokenCache.set(cacheKey, { token: result.token, expiresAtMs: expMs })
				this.tokenRateLimitUntil.delete(cacheKey)
				this.tokenOutageUntil.delete(cacheKey)
				await persistDoconchainApiToken({
					email,
					clientKey,
					token: result.token,
					expiresAtMs: expMs,
				})

				if (this.isSensitiveLoggingEnabled()) {
					this.logTokenDecision(
						`DC TOKEN (sensitive) minted email=${email} token=${this.formatBearerForLogs(result.token)}`,
						"warn"
					)
				} else {
					this.logTokenDecision(
						`DC token minted (cache miss) email=${email} jwtExp=${jwtExp ? "yes" : "opaque/6mo"} token=${this.formatBearerForLogs(result.token)}`
					)
				}
				return { token: result.token }
			}

			if (result.status === 429) {
				const retryMs = this.parseDoconchainRetryAfterMs(429, result.json)
				this.tokenRateLimitUntil.set(cacheKey, Date.now() + retryMs)
				const cachedAfter429 = this.tokenCache.get(cacheKey)
				if (cachedAfter429 && Date.now() < cachedAfter429.expiresAtMs) {
					this.log.warn(
						`DC token rate limited for ${email}; reusing cached token (${Math.ceil(retryMs / 1000)}s cooldown)`
					)
					return { token: cachedAfter429.token }
				}
				if (attempt === 0) {
					this.log.warn(
						`DC token rate limited for ${email}; waiting ${Math.ceil(retryMs / 1000)}s before retry`
					)
					await this.sleepMs(retryMs)
					continue
				}
				return {
					failure: `${email}: 429 ${result.raw.slice(0, 200)}`,
				}
			}

			if (isDoconchainTokenUpstreamOutage(result.status, result.raw)) {
				this.tokenOutageUntil.set(cacheKey, Date.now() + DOCONCHAIN_TOKEN_OUTAGE_COOLDOWN_MS)
				this.log.warn(
					`DC token upstream outage for ${email} status=${result.status}; cooldown ${DOCONCHAIN_TOKEN_OUTAGE_COOLDOWN_MS / 1000}s (no remint loop)`
				)
			}

			return {
				failure: `${email}: ${result.status} ${result.raw.slice(0, 200)}`,
			}
		}

		return { failure: `${email}: token mint failed after rate-limit retry` }
	}

	/**
	 * Bearer for DocOnChain API.
	 *
	 * **Signing session model:** Initiate Signing / new booking project create should call
	 * {@link remintAccessTokenForSigningSession} once (force remint + upsert DB). Plot, sign
	 * links, and finish reuse that stored token via normal {@link getAccessToken} until the next
	 * initiate (or until verify/401/`null.token` forces a remint).
	 *
	 * **One JWT per DocOnChain user email** is cached in-process and in Postgres
	 * (`doconchain_api_tokens`) and reused until near JWT expiry (or until
	 * {@link clearTokenCacheForEmail} after a 401). On DB hydrate, tokens are checked with
	 * `POST /api/v2/auth/verify` when `DOCONCHAIN_ORG_INVITE_CODE` is set; 401 clears and remints.
	 * Reminting via `POST /api/v2/generate/token` revokes prior tokens for that api_client and kills open
	 * DocOnChain browser sessions (short sign/plot links die → SESSION ENDED).
	 * Concurrent mints for the same email+client are coalesced.
	 *
	 * ENPs who belong to a Quanby firm linked to a DocOnChain sub-org mint JWTs with that
	 * sub-org's stored `client_key` / `client_secret` via `POST …/api/v2/generate/token`.
	 * Parent-org admin calls (`forceParentCredentials`) and ENPs without sub-org credentials
	 * use `DOCONCHAIN_CLIENT_KEY` + `DOCONCHAIN_CLIENT_SECRET`.
	 *
	 * If `DOCONCHAIN_API_TOKEN` is set, it is returned as-is unless `DOCONCHAIN_FORCE_GENERATED_TOKEN=true` — then generation
	 * runs anyway. A static token must belong to the **same DC user** as the vault/project owner or `GET /vault/items/...`
	 * returns **401** (`E_UNAUTHORIZED_ACCESS`).
	 *
	 * Otherwise: `POST .../api/v2/generate/token` with `client_key`, `client_secret`, and `email`.
	 * Org fallback is skipped for sub-org credentials so sub-org plotting uses the linked
	 * sub-org client key/secret and the ENP email only.
	 */
	async getAccessToken(
		enpEmail: string,
		options?: {
			allowMock?: boolean
			allowOrgFallback?: boolean
			/** Mint a per-ENP JWT instead of returning `DOCONCHAIN_API_TOKEN` (required for sign-link generate on ENP-owned projects). */
			preferGenerated?: boolean
			/** Always mint with parent env credentials (sub-org create/list/credits, auto-join). */
			forceParentCredentials?: boolean
			/**
			 * Clear memory+DB and mint a fresh token (Initiate Signing / new booking session start).
			 * Prefer {@link remintAccessTokenForSigningSession} so multi-doc Initiate All coalesces.
			 */
			forceRemint?: boolean
			/** Prefer session Personal vs Firm for DocOnChain branding (firm logo only in firm workspace). */
			activeContext?: "personal" | "firm" | null
		}
	): Promise<string> {
		const allowMock = options?.allowMock ?? true
		const allowOrgFallback = options?.allowOrgFallback ?? true
		const preferGenerated = options?.preferGenerated ?? false
		const staticToken = env.DOCONCHAIN_API_TOKEN
		const forceGenerated = env.DOCONCHAIN_FORCE_GENERATED_TOKEN === "true"

		if (options?.forceRemint) {
			await this.clearTokenCacheForEmail(enpEmail)
			this.logTokenDecision(
				`DC token force remint (signing session) email=${enpEmail.trim()}`,
				"warn"
			)
		}

		const baseUrl = env.DOCONCHAIN_API_URL
		const credentials = await resolveDoconchainApiCredentialsForEmail(enpEmail, {
			forceParent: options?.forceParentCredentials,
			activeContext: options?.activeContext,
		})
		const useSubOrgCredentials = credentials?.source === "sub-org"
		if (staticToken && !forceGenerated && !preferGenerated && !useSubOrgCredentials) {
			return staticToken
		}
		const clientKey = credentials?.clientKey
		const clientSecret = credentials?.clientSecret
		if (!baseUrl || !clientKey || !clientSecret) {
			if (!allowMock) {
				throw new Error(
					"DOCONCHAIN is not configured. Set DOCONCHAIN_API_URL, DOCONCHAIN_CLIENT_KEY, and DOCONCHAIN_CLIENT_SECRET."
				)
			}
			return `mock_dc_token_${createHash("sha256").update(enpEmail).digest("hex").slice(0, 32)}`
		}

		const emailPrimary = enpEmail.trim()
		const emailFallback =
			allowOrgFallback && !useSubOrgCredentials
				? (doconchainOrgEmailFallback()?.trim() ?? emailPrimary)
				: emailPrimary
		const tryEmails =
			emailFallback === emailPrimary ? [emailPrimary] : [emailPrimary, emailFallback]

		let lastTokenFailure: string | undefined

		for (const email of tryEmails) {
			const minted = await this.mintAndCacheTokenForEmail(email, baseUrl, clientKey, clientSecret)
			if ("token" in minted) {
				if (useSubOrgCredentials) {
					this.logDcVerbose(
						`DC token used sub-org credentials uuid=${credentials?.subOrganizationUuid?.slice(0, 8) ?? "unknown"}… email=${email}`
					)
				}
				return minted.token
			}
			lastTokenFailure = minted.failure
			this.log.warn(`DC token failed for ${email}: ${minted.failure.replace(/^[^:]+:\s*/, "")}`)
			// Same DocOnChain outage — do not cascade org-email fallback into another 504 wait.
			if (isDoconchainTokenUpstreamOutage(0, minted.failure) || /\b5\d\d\b/.test(minted.failure)) {
				break
			}
		}

		// DocOnChain staging can temporarily fail token minting (e.g. Redis MISCONF). If a static token is configured,
		// fall back instead of hard-failing QuickSign / meeting notarized PDF flows.
		if (staticToken && !useSubOrgCredentials) {
			this.log.warn(
				`DocOnChain token generation failed for all candidate emails; falling back to DOCONCHAIN_API_TOKEN.${
					forceGenerated
						? " (DOCONCHAIN_FORCE_GENERATED_TOKEN=true — fix DocOnChain /generate/token or unset force-generated mode when DC is healthy.)"
						: ""
				}${lastTokenFailure ? ` Last failure: ${lastTokenFailure}` : ""}`
			)
			return staticToken
		}

		if (doconchainDevMockOnFailure() && allowMock) {
			this.log.warn(
				`DocOnChain token mint failed; using dev mock token (DOCONCHAIN_DEV_MOCK_ON_FAILURE=true).${
					lastTokenFailure ? ` Last failure: ${lastTokenFailure}` : ""
				}`
			)
			return `mock_dc_token_${createHash("sha256").update(enpEmail).digest("hex").slice(0, 32)}`
		}

		const suffix = lastTokenFailure ? ` Last failure: ${lastTokenFailure}` : ""
		throw new Error(
			`Could not obtain DOCONCHAIN token for configured emails.${suffix} Set DOCONCHAIN_API_TOKEN as a fallback when DocOnChain /generate/token is unavailable, enable DOCONCHAIN_DEV_MOCK_ON_FAILURE=true for local UI-only testing, or fix the DocOnChain environment.`
		)
	}

	/**
	 * Mint once at Initiate Signing / new booking project create, upsert DB, reuse for plot→finish.
	 * Coalesces multi-doc "Initiate All" so doc 2 does not remint and kill doc 1's session.
	 */
	async remintAccessTokenForSigningSession(
		enpEmail: string,
		options?: {
			allowMock?: boolean
			allowOrgFallback?: boolean
			preferGenerated?: boolean
			forceParentCredentials?: boolean
			activeContext?: "personal" | "firm" | null
		}
	): Promise<string> {
		const key = enpEmail.trim().toLowerCase()
		if (!key) {
			throw new Error("ENP email is required to remint a DocOnChain signing-session token")
		}
		const now = Date.now()
		const lastAt = this.signingSessionRemintAtByEmail.get(key) ?? 0
		if (now - lastAt < DoconchainAdapterService.SIGNING_SESSION_REMINT_COALESCE_MS) {
			this.logTokenDecision(
				`DC signing-session remint coalesced email=${enpEmail.trim()} (multi-doc initiate)`
			)
			return this.getAccessToken(enpEmail, {
				...options,
				preferGenerated: options?.preferGenerated ?? true,
				forceRemint: false,
			})
		}
		this.signingSessionRemintAtByEmail.set(key, now)
		return this.getAccessToken(enpEmail, {
			...options,
			preferGenerated: options?.preferGenerated ?? true,
			forceRemint: true,
		})
	}

	/**
	 * `POST /api/v2/projects?user_type=ENTERPRISE_API` — Create Project (multipart PDF upload).
	 * `data.uuid` is the **only** project id to persist as `doconchainProjectUuid`.
	 */
	async createProjectFromPdf(args: {
		token: string
		pdf: Buffer
		/**
		 * Ignored for multipart upload. Create-project always sends
		 * {@link DOCONCHAIN_UPLOAD_FILENAME} so document titles cannot corrupt the body.
		 */
		filename: string
		documentStampJson: string
		/** When true, project creator is not auto-queued as a signer until explicitly added. */
		creatorAsViewer?: boolean
		/** When false, recipients cannot be edited after creation (DocOnChain default). */
		userListEditable?: boolean
		/** `DOCUMENT` | `TEMPLATE` — defaults to `DOCUMENT`. */
		projectType?: "DOCUMENT" | "TEMPLATE"
		/** Password for the completed signed PDF (`document_password` on Create Project). */
		documentPassword?: string
		allowMock?: boolean
	}): Promise<{ uuid: string }> {
		const allowMock = args.allowMock ?? true
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || !this.isConfigured() || args.token.startsWith("mock_dc_token_")) {
			if (!allowMock) {
				throw new Error(
					"DOCONCHAIN create-project API requires a valid configured token and base URL."
				)
			}
			return { uuid: randomUUID() }
		}

		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const fields: Record<string, string> = {
			document_stamp: args.documentStampJson,
			user_list_editable: args.userListEditable === true ? "true" : "false",
			creator_as_viewer: args.creatorAsViewer === true ? "true" : "false",
			type: args.projectType ?? "DOCUMENT",
		}
		const documentPassword = args.documentPassword?.trim()
		if (!documentPassword) {
			throw new Error(
				"DocOnChain create-project requires a non-empty document_password for the sealed PDF."
			)
		}
		fields.document_password = documentPassword

		// Must be on `fields` before multipart framing — otherwise DocOnChain never receives
		// top-level quanby_url and the seal QR falls back to DOC Verify.
		const quanbyUrl = describeDoconchainStampQuanbyUrl(args.documentStampJson)
		if (quanbyUrl) {
			fields.quanby_url = quanbyUrl
		}
		this.log.log(
			`DC create project request endpoint=/api/v2/projects userType=ENTERPRISE_API pdfBytes=${args.pdf.length} stampBytes=${Buffer.byteLength(args.documentStampJson, "utf8")} type=${fields.type} creatorAsViewer=${fields.creator_as_viewer} userListEditable=${fields.user_list_editable} passwordSet=${Boolean(documentPassword)} quanbyUrl=${quanbyUrl ?? "—"}`
		)
		if (quanbyUrl?.includes("localhost") || quanbyUrl?.includes("127.0.0.1")) {
			this.log.warn(
				`DC stamp quanby_url uses a loopback host (${quanbyUrl}) — set DOCONCHAIN_COMMISSION_QR_PUBLIC_URL to a public HTTPS origin so the ENP Commission QR opens /verify/enp-commission`
			)
		}

		// Guard at the API boundary: ignore caller filenames (titles break multipart) and
		// reject bad/encrypted bytes before DocOnChain sees them.
		assertDoconchainUploadablePdf(args.pdf)
		const body = buildDoconchainCreateProjectMultipart({
			boundary,
			fields,
			pdf: args.pdf,
		})

		const res = await fetch(
			`${baseUrl.replace(/\/$/, "")}/api/v2/projects?user_type=ENTERPRISE_API`,
			{
				method: "POST",
				headers: {
					"Authorization": `Bearer ${args.token}`,
					"Content-Type": `multipart/form-data; boundary=${boundary}`,
				},
				body,
			}
		)
		const raw = await res.text()
		let json: unknown
		try {
			json = JSON.parse(raw) as Record<string, unknown>
		} catch {
			throw new Error(`DC create project non-JSON (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (!res.ok) {
			if (res.status === 400 && /corrupted|encrypted|unsupported/i.test(raw)) {
				this.log.warn(
					`DC create project rejected PDF bytes=${args.pdf.length} filename=${DOCONCHAIN_UPLOAD_FILENAME} body=${raw.slice(0, 200)}`
				)
				throw new Error(
					`DC create project 400: DocOnChain rejected the PDF (corrupted, encrypted, or unsupported). Re-upload an unlocked PDF and try again.`
				)
			}
			throw new Error(`DC create project ${res.status}: ${raw.slice(0, 400)}`)
		}
		const root = json as { data?: Record<string, unknown> }
		const data = (root.data ?? json) as Record<string, unknown>
		const uuid = (data.uuid ?? data.project_uuid ?? data.id) as string | undefined
		if (!uuid)
			throw new Error(`DC create project missing uuid: ${JSON.stringify(json).slice(0, 300)}`)
		const uuidTrimmed = String(uuid).trim()
		if (!isDoconchainCreateProjectUuidShape(uuidTrimmed)) {
			throw new Error(
				`DC create project returned non-create-project id (…${uuidTrimmed.slice(-12)} len=${uuidTrimmed.length}); refusing to persist (avoids /projects E_ROUTE_NOT_FOUND loops)`
			)
		}
		this.log.log(
			`DC create project response status=${res.status} uuid=${uuidTrimmed} payloadKeys=${this.payloadKeysForLog(json)}`
		)
		return { uuid: uuidTrimmed }
	}

	/**
	 * DocOnChain ENTERPRISE_API add signer.
	 * Projects are created via `POST /api/v2/projects`, so try v2 signers first, then legacy `/projects/.../signers`.
	 */
	async addSigner(args: {
		token: string
		projectUuid: string
		email: string
		firstName: string
		lastName: string
		/** DocOnChain signing group (1 = same group). Turn order is enforced by QLegal, not this field. */
		sequence: number
		/** ME = project owner/notary; GUEST = external signer (DocOnChain enum). */
		signerType?: "ME" | "GUEST"
		/** DocOnChain participant role on the project. */
		signerRole?: "Signer" | "Viewer"
		allowMock?: boolean
	}): Promise<void> {
		const allowMock = args.allowMock ?? true
		const baseUrl = env.DOCONCHAIN_API_URL
		const projectUuid = args.projectUuid.trim()
		if (!baseUrl || !this.isConfigured() || args.token.startsWith("mock_dc_token_")) {
			if (!allowMock) {
				throw new Error("DOCONCHAIN add signer requires a valid configured token and base URL.")
			}
			return
		}
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			throw new Error(
				`DocOnChain add-signer refused: id is not a create-project slug (…${projectUuid.slice(-12)} len=${projectUuid.length})`
			)
		}

		const signerType = args.signerType ?? "GUEST"
		const signerRole = args.signerRole ?? "Signer"
		const payload = JSON.stringify({
			email: args.email.trim(),
			first_name: args.firstName.trim(),
			last_name: args.lastName.trim(),
			type: signerType,
			signer_role: signerRole,
			sequence: args.sequence,
			receives_email_notifs: 1,
		})

		const headers = {
			"Content-Type": "application/json",
			"Authorization": `Bearer ${args.token}`,
		} as const

		const root = baseUrl.replace(/\/$/, "")
		const encodedUuid = encodeURIComponent(projectUuid)
		const urls = [
			`${root}/api/v2/projects/${encodedUuid}/signers?user_type=ENTERPRISE_API`,
			`${root}/projects/${encodedUuid}/signers?user_type=ENTERPRISE_API`,
		]

		let lastBad = ""
		for (let i = 0; i < urls.length; i++) {
			const url = urls[i]!
			const res = await fetch(url, { method: "POST", headers, body: payload })
			if (res.status === 409) return

			const raw = await res.text()
			const rawLower = raw.toLowerCase()

			if (res.ok) return

			if (
				rawLower.includes("already") ||
				rawLower.includes("duplicate") ||
				rawLower.includes("exists")
			) {
				return
			}

			lastBad = `${res.status}: ${raw.slice(0, 420)}`

			if (res.status === 422) {
				throw new Error(`DC add signer ${lastBad}`)
			}

			const hasAlternate = i < urls.length - 1
			const projectMissingOnRoute =
				res.status === 404 ||
				((res.status === 400 || res.status === 403) &&
					(rawLower.includes("project not found") || rawLower.includes("not found")))

			if (hasAlternate && projectMissingOnRoute) {
				this.log.warn(
					`DC add signer ${res.status} on ${url.includes("/api/v2/") ? "v2" : "legacy"} route, retrying alternate (${args.projectUuid.slice(0, 8)}…)`
				)
				continue
			}

			throw new Error(`DC add signer ${lastBad}`)
		}

		throw new Error(`DC add signer failed after retries: ${lastBad}`)
	}

	async autoJoinMemberInOrganization(args: {
		token: string
		email: string
		firstName: string
		lastName: string
		role: string
		organizationId: string
	}): Promise<{ memberId: string | null; alreadyMember: boolean }> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) {
			return { memberId: null, alreadyMember: false }
		}

		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const body = buildDoconchainMultipartBody(boundary, {
			"data[0][email]": args.email,
			"data[0][first_name]": args.firstName,
			"data[0][last_name]": args.lastName,
			"data[0][role]": args.role,
			"data[0][organization_id]": args.organizationId,
		})

		const res = await fetch(
			`${baseUrl.replace(/\/$/, "")}/api/v2/organization/members/auto-join?user_type=ENTERPRISE_API`,
			{
				method: "POST",
				headers: {
					"Authorization": `Bearer ${args.token}`,
					"user-token": args.token,
					"Content-Type": `multipart/form-data; boundary=${boundary}`,
				},
				body,
			}
		)

		const raw = await res.text()
		const alreadyInAnotherOrganization = isDoconchainExistingOrganizationEmailError(raw)
		const alreadyMember =
			!alreadyInAnotherOrganization &&
			(res.status === 409 || /already (exists|a member|joined)/i.test(raw))
		if (!res.ok && !alreadyMember) {
			throw new Error(`DC auto-join ${res.status}: ${raw.slice(0, 400)}`)
		}

		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			json = null
		}
		const memberId = this.extractMemberIdFromDoconchainPayload(json, args.email)
		this.invalidateOrganizationMemberCaches(args.email)
		return { memberId, alreadyMember }
	}

	/**
	 * `GET /api/v2/organization/members` — true when email is on the configured parent org roster.
	 * Returns `"unknown"` when DocOnChain is not configured or the roster lookup fails.
	 */
	async isEmailMemberOfConfiguredParentOrganization(email: string): Promise<boolean | "unknown"> {
		const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
		if (!organizationId || !this.isConfigured()) return "unknown"
		const normalized = email.trim().toLowerCase()
		if (!normalized) return "unknown"

		const cached = this.parentOrgMembershipCache.get(normalized)
		if (cached && Date.now() < cached.expiresAt) {
			return cached.value
		}

		try {
			const result = await this.withParentOrgAuthRetry(async token => {
				const searched = await this.searchOrganizationMemberRowByEmail(token, normalized)
				if (searched) {
					const mapped = this.mapOrganizationMemberRow(searched)
					return isDoconchainParentOrgMemberRow(mapped.organizationId, organizationId)
				}
				const rows = await this.fetchOrganizationMemberRowsWithToken(token)
				const match = rows.find(row => this.recordMentionsEmail(row, normalized))
				if (!match) return false
				const mapped = this.mapOrganizationMemberRow(match)
				return isDoconchainParentOrgMemberRow(mapped.organizationId, organizationId)
			})
			this.parentOrgMembershipCache.set(normalized, {
				expiresAt: Date.now() + PARENT_ORG_MEMBERSHIP_CACHE_MS,
				value: result,
			})
			return result
		} catch (err) {
			this.log.warn(
				`DC parent membership check failed for ${normalized}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
			this.parentOrgMembershipCache.set(normalized, {
				expiresAt: Date.now() + PARENT_ORG_MEMBERSHIP_UNKNOWN_CACHE_MS,
				value: "unknown",
			})
			return "unknown"
		}
	}

	/**
	 * `GET /api/v2/organization/members?user_type=ENTERPRISE_API`
	 * Uses parent-org token (Quanby org email).
	 */
	async fetchOrganizationMembers(): Promise<
		Array<{
			id: string
			name: string
			email: string
			role: string | null
			organizationId: string | null
			status: string | null
		}>
	> {
		return this.withParentOrgAuthRetry(token => this.fetchOrganizationMembersWithToken(token))
	}

	private async fetchOrganizationMembersWithToken(token: string): Promise<
		Array<{
			id: string
			name: string
			email: string
			role: string | null
			organizationId: string | null
			status: string | null
		}>
	> {
		const rows = await this.fetchOrganizationMemberRowsWithToken(token)
		return rows.map(item => this.mapOrganizationMemberRow(item)).filter(m => m.id)
	}

	private async fetchOrganizationMemberRowsWithToken(
		token: string
	): Promise<Array<Record<string, unknown>>> {
		const now = Date.now()
		const cached = this.organizationMemberRowsCache.get(token)
		if (cached && now < cached.expiresAt) {
			return cached.rows
		}
		const inflight = this.organizationMemberRowsInflight.get(token)
		if (inflight) return inflight

		const promise = this.fetchOrganizationMemberRowsUncached(token)
			.then(rows => {
				this.organizationMemberRowsCache.set(token, {
					expiresAt: Date.now() + ORGANIZATION_MEMBER_ROWS_CACHE_MS,
					rows,
				})
				return rows
			})
			.finally(() => {
				this.organizationMemberRowsInflight.delete(token)
			})
		this.organizationMemberRowsInflight.set(token, promise)
		return promise
	}

	private async fetchOrganizationMemberRowsUncached(
		token: string
	): Promise<Array<Record<string, unknown>>> {
		const first = await this.fetchOrganizationMembersPageWithToken(token, 1)
		const rows = [...first.rows]
		const reportedLastPage = paginatorLastPage(first.json)
		if (reportedLastPage > 1) {
			const lastPage = Math.min(reportedLastPage, ORGANIZATION_MEMBER_ROSTER_MAX_PAGES)
			for (let page = 2; page <= lastPage; page++) {
				const next = await this.fetchOrganizationMembersPageWithToken(token, page)
				rows.push(...next.rows)
			}
			return rows
		}

		// DocOnChain's members endpoint returns a bare `data` array with no paginator
		// metadata, so walk pages until one comes back empty or short.
		const pageSize = first.rows.length
		if (pageSize === 0) return rows
		const firstId = this.mapOrganizationMemberRow(first.rows[0]!).id
		for (let page = 2; page <= ORGANIZATION_MEMBER_ROSTER_MAX_PAGES; page++) {
			const next = await this.fetchOrganizationMembersPageWithToken(token, page)
			if (next.rows.length === 0) break
			// Guard against an API that ignores `page` and keeps returning page 1.
			if (this.mapOrganizationMemberRow(next.rows[0]!).id === firstId) break
			rows.push(...next.rows)
			if (next.rows.length < pageSize) break
		}
		return rows
	}

	private async fetchOrganizationMembersPageWithToken(
		token: string,
		page: number,
		query: Record<string, string> = {}
	): Promise<{ json: unknown; rows: Array<Record<string, unknown>> }> {
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const params = new URLSearchParams({ user_type: "ENTERPRISE_API", ...query })
		if (page > 1) params.set("page", String(page))
		const url = `${apiV2}/organization/members?${params.toString()}`
		const res = await fetch(url, {
			headers: {
				"Authorization": `Bearer ${token}`,
				"user-token": token,
				"Accept": "application/json",
			},
		})
		const raw = await res.text()
		if (!res.ok) {
			throw new Error(`DC organization members HTTP ${res.status}: ${raw.slice(0, 200)}`)
		}
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			throw new Error(`DC organization members returned non-JSON: ${raw.slice(0, 120)}`)
		}
		return { json, rows: this.parseDoconchainMemberRows(json) }
	}

	private mapOrganizationMemberRow(item: Record<string, unknown>): {
		id: string
		name: string
		email: string
		role: string | null
		organizationId: string | null
		status: string | null
	} {
		const nestedUser =
			this.asRecord(item.user) ?? this.asRecord(item.account) ?? this.asRecord(item.profile)
		const nestedAttrs = this.asRecord(item.attributes)
		const nestedMembership =
			this.asRecord(item.pivot) ??
			this.asRecord(item.membership) ??
			this.asRecord(item.organization_member) ??
			this.asRecord(item.organizationMember)
		const first =
			this.readStringField(item, "first_name", "firstName") ||
			(nestedUser ? this.readStringField(nestedUser, "first_name", "firstName") : null)
		const last =
			this.readStringField(item, "last_name", "lastName") ||
			(nestedUser ? this.readStringField(nestedUser, "last_name", "lastName") : null)
		const combinedName = [first, last].filter(Boolean).join(" ").trim()
		const email =
			this.readStringField(item, "email", "user_email", "userEmail", "contact_email") ||
			(nestedUser ? this.readStringField(nestedUser, "email", "user_email", "userEmail") : null) ||
			(nestedAttrs ? this.readStringField(nestedAttrs, "email") : null) ||
			""
		return {
			id:
				pickDoconchainMemberId({
					memberId:
						this.readStringField(
							item,
							"member_id",
							"memberId",
							"organization_member_id",
							"sub_org_member_id",
							"subOrgMemberId"
						) ??
						(nestedMembership
							? this.readStringField(nestedMembership, "id", "member_id", "memberId")
							: null),
					id: this.readStringField(item, "id"),
				}) ?? "",
			name:
				this.readStringField(item, "name", "full_name", "fullName") ||
				combinedName ||
				email ||
				"Unknown",
			email,
			role: this.readStringField(
				item,
				"role",
				"access_level",
				"accessLevel",
				"organization_role",
				"organizationRole"
			),
			organizationId: this.readStringField(item, "organization_id", "organizationId", "org_id"),
			status: this.readStringField(item, "status", "membership_status", "membershipStatus"),
		}
	}

	/**
	 * `GET /api/v2/sub-organizations/:subOrganizationUuid/members?user_type=ENTERPRISE_API`
	 */
	async fetchSubOrganizationMembers(subOrganizationUuid: string): Promise<
		Array<{
			id: string | null
			name: string
			email: string
			role: string | null
			status: string | null
		}>
	> {
		const uuid = subOrganizationUuid.trim()
		if (!uuid) throw new Error("Sub-organization UUID is required")
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const url = `${apiV2}/sub-organizations/${encodeURIComponent(uuid)}/members?user_type=ENTERPRISE_API`
		const raw = await this.withParentOrgAuthRetry(async token => {
			const res = await fetch(url, {
				headers: {
					"Authorization": `Bearer ${token}`,
					"user-token": token,
					"Accept": "application/json",
				},
			})
			const text = await res.text()
			if (!res.ok) {
				throw new Error(`DC sub-organization members HTTP ${res.status}: ${text.slice(0, 200)}`)
			}
			return text
		})
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			throw new Error(`DC sub-organization members returned non-JSON: ${raw.slice(0, 120)}`)
		}
		return this.parseDoconchainMemberRows(json)
			.map(item => {
				const mapped = this.mapOrganizationMemberRow(item)
				return {
					id: mapped.id || null,
					name: mapped.name,
					email: mapped.email,
					role: mapped.role,
					status: mapped.status,
				}
			})
			.filter(m => m.email || m.name !== "Unknown")
	}

	/**
	 * `DELETE /api/v2/sub-organizations/:subOrganizationUuid/members/:subOrgMemberId?user_type=ENTERPRISE_API`
	 */
	async deleteSubOrganizationMember(args: {
		subOrganizationUuid: string
		subOrgMemberId: string
	}): Promise<void> {
		const uuid = args.subOrganizationUuid.trim()
		const memberId = args.subOrgMemberId.trim()
		if (!uuid) throw new Error("Sub-organization UUID is required")
		if (!memberId) throw new Error("Sub-organization member ID is required")
		const token = await this.getParentOrgAccessToken()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const url = `${apiV2}/sub-organizations/${encodeURIComponent(uuid)}/members/${encodeURIComponent(memberId)}?user_type=ENTERPRISE_API`
		const res = await fetch(url, {
			method: "DELETE",
			headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
		})
		const raw = await res.text()
		if (!res.ok) {
			let detail = raw.slice(0, 400)
			try {
				const errJson: unknown = raw ? JSON.parse(raw) : null
				const errRoot = this.asRecord(errJson)
				if (typeof errRoot?.message === "string") detail = errRoot.message
				else if (typeof errRoot?.error === "string") detail = errRoot.error
			} catch {
				// keep raw
			}
			throw new Error(`DC delete sub-org member failed (${res.status}): ${detail}`)
		}
	}

	/**
	 * `PUT /api/v2/organization/members/:memberId/move`
	 * Multipart: organization_id, role.
	 */
	async moveOrganizationMember(args: {
		memberId: string
		organizationId: string
		role: string
	}): Promise<{
		id: string
		organizationId: string | null
		role: string | null
		email: string | null
		name: string | null
		status: string | null
	}> {
		return this.withParentOrgAuthRetry(token =>
			this.moveOrganizationMemberWithToken(token, {
				memberId: args.memberId,
				organizationId: args.organizationId,
				role: args.role,
			})
		)
	}

	/**
	 * Resolve a movable member id (parent roster, member-token, or sibling sub-org scan)
	 * and move that email into `organizationId` (parent or sub-org numeric id).
	 * Used when auto-join rejects "already exist in your or another organization".
	 */
	async moveExistingOrganizationMemberToOrganization(args: {
		email: string
		organizationId: string
		role?: string
		knownMemberId?: string | null
	}): Promise<boolean> {
		const email = args.email.trim().toLowerCase()
		const organizationId = args.organizationId.trim()
		const role = args.role?.trim() || "Member"
		if (!email || !organizationId) return false
		return this.withParentOrgAuthRetry(parentToken =>
			this.moveExistingOrganizationMemberToSubOrg(
				parentToken,
				email,
				organizationId,
				role,
				args.knownMemberId
			)
		)
	}

	private async moveOrganizationMemberWithToken(
		token: string,
		args: {
			memberId: string
			organizationId: string
			role: string
		}
	): Promise<{
		id: string
		organizationId: string | null
		role: string | null
		email: string | null
		name: string | null
		status: string | null
	}> {
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const memberId = encodeURIComponent(args.memberId.trim())
		if (!isNumericDoconchainId(args.memberId)) {
			this.log.warn(
				`DC move using non-numeric member id "${args.memberId.trim().slice(0, 36)}"; integer member_id is preferred`
			)
		}
		const organizationId = await this.requireNumericOrganizationId(args.organizationId)
		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const body = buildDoconchainMultipartBody(boundary, {
			organization_id: organizationId,
			role: args.role.trim() || "Member",
		})
		const url = `${apiV2}/organization/members/${memberId}/move?user_type=ENTERPRISE_API`
		const res = await fetch(url, {
			method: "PUT",
			headers: {
				"Authorization": `Bearer ${token}`,
				"user-token": token,
				"Accept": "application/json",
				"Content-Type": `multipart/form-data; boundary=${boundary}`,
			},
			body,
		})
		const raw = await res.text()
		if (!res.ok) {
			let detail = raw.slice(0, 400)
			try {
				const errJson: unknown = raw ? JSON.parse(raw) : null
				const errRoot = this.asRecord(errJson)
				if (typeof errRoot?.message === "string") detail = errRoot.message
				else if (typeof errRoot?.error === "string") detail = errRoot.error
			} catch {
				// keep raw
			}
			throw new Error(`DC move member failed (${res.status}): ${detail}`)
		}
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			throw new Error(`DC move member returned non-JSON: ${raw.slice(0, 120)}`)
		}
		const unwrapped = this.unwrapDoconchainData(json)
		const root = this.asRecord(unwrapped) ?? this.asRecord(json) ?? {}
		const result = {
			id: this.readStringField(root, "id", "member_id", "memberId") ?? args.memberId,
			organizationId: this.readStringField(root, "organization_id", "organizationId"),
			role: this.readStringField(root, "role"),
			email: this.readStringField(root, "email"),
			name: this.readStringField(root, "name"),
			status: this.readStringField(root, "status"),
		}
		this.invalidateOrganizationMemberCaches(result.email ?? undefined)
		return result
	}

	/**
	 * `POST /api/v2/sub-organizations/:uuid/members`
	 * Adds a user directly to the sub-org. `organization_id` here is the sub-org UUID.
	 */
	private async addMemberToDoconchainSubOrganizationWithToken(
		token: string,
		args: {
			email: string
			firstName: string
			lastName: string
			role: string
			subOrganizationUuid: string
			numericOrganizationId: string
			organizationName?: string | null
			organizationType?: string | null
		}
	): Promise<{ added: boolean; alreadyExists: boolean }> {
		const uuid = args.subOrganizationUuid.trim()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const organization = JSON.stringify({
			id: Number(args.numericOrganizationId),
			uuid,
			...(args.organizationName ? { name: args.organizationName } : {}),
			...(args.organizationType ? { sub_organization_type_name: args.organizationType } : {}),
		})
		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const body = buildDoconchainMultipartBody(boundary, {
			"data[0][email]": args.email,
			"data[0][first_name]": args.firstName,
			"data[0][last_name]": args.lastName,
			"data[0][role]": args.role.trim() || "Member",
			"data[0][organization_id]": uuid,
			"data[0][organization]": organization,
		})
		const url = `${apiV2}/sub-organizations/${encodeURIComponent(uuid)}/members?user_type=ENTERPRISE_API`
		const res = await fetch(url, {
			method: "POST",
			headers: {
				"Authorization": `Bearer ${token}`,
				"user-token": token,
				"Accept": "application/json",
				"Content-Type": `multipart/form-data; boundary=${boundary}`,
			},
			body,
		})
		const raw = await res.text()
		const alreadyExists = res.status === 409 || /already (exists|a member|joined)/i.test(raw)
		if (!res.ok && !alreadyExists) {
			throw new Error(`DC add sub-org member failed (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (alreadyExists) {
			this.invalidateOrganizationMemberCaches(args.email)
			return { added: false, alreadyExists: true }
		}
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			json = null
		}
		const root = this.asRecord(json)
		if (root?.success === false) {
			const detail =
				this.readStringField(root, "message", "error") ?? "DocOnChain rejected the member add"
			throw new Error(`DC add sub-org member failed: ${detail}`)
		}
		this.invalidateOrganizationMemberCaches(args.email)
		return { added: true, alreadyExists: false }
	}

	/** Auto-join a user into a specific org/sub-org using the parent-org token. */
	async autoJoinMemberToOrganization(args: {
		email: string
		firstName: string
		lastName: string
		role: string
		organizationId: string
	}): Promise<{ memberId: string | null; alreadyMember: boolean }> {
		return this.withParentOrgAuthRetry(token =>
			this.autoJoinMemberInOrganization({
				token,
				email: args.email.trim(),
				firstName: args.firstName.trim(),
				lastName: args.lastName.trim(),
				role: args.role.trim() || "Member",
				organizationId: args.organizationId.trim(),
			})
		)
	}

	/**
	 * Add a member to a DocOnChain sub-org.
	 * Prefer POST sub-org members; fall back to moving an existing organization member.
	 * A successful DocOnChain add/move is enough — the sub-org member list can lag.
	 */
	async joinMemberToDoconchainSubOrganization(args: {
		email: string
		firstName: string
		lastName: string
		role?: string
		doconchainOrganizationId: string
		subOrganizationUuid: string
		/** Re-run add/move even when the member list already shows this email. */
		force?: boolean
		/**
		 * Member id from a preceding parent-org auto-join. Prefer moving this id into the
		 * target sub-org — DocOnChain rejects POST sub-org members when the email already
		 * sits on the parent (or another) organization.
		 */
		knownMemberId?: string | null
	}): Promise<void> {
		const email = args.email.trim().toLowerCase()
		const role = args.role?.trim() || "Member"
		const targetOrgId = args.doconchainOrganizationId.trim()
		const subUuid = args.subOrganizationUuid.trim()
		const knownMemberId = args.knownMemberId?.trim() || null
		if (!email || !targetOrgId || !subUuid) {
			throw new Error("Email, DocOnChain organization id, and sub-organization UUID are required")
		}

		const live = await this.resolveLiveSubOrganization(targetOrgId, subUuid)
		const numericOrgId = resolveNumericOrganizationId({
			liveId: live?.id,
			storedId: targetOrgId,
			storedUuid: subUuid,
		})
		const liveUuid = live?.uuid?.trim() || subUuid
		if (!numericOrgId) {
			throw new Error(
				`DocOnChain sub-organization "${live?.name ?? subUuid}" is missing a numeric organization_id required to add members`
			)
		}
		this.log.log(`DC join ${email} organization_id=${numericOrgId} uuid=${liveUuid.slice(0, 8)}…`)

		const inTargetOrg = async (): Promise<boolean> => {
			try {
				const subMembers = await this.fetchSubOrganizationMembers(liveUuid)
				return subMembers.some(m => m.email.trim().toLowerCase() === email)
			} catch {
				return false
			}
		}

		if (!args.force && (await inTargetOrg())) return

		const waitUntilInTargetOrg = async (): Promise<boolean> => {
			for (const delayMs of [0, 500, 1200, 2500]) {
				if (delayMs > 0) await sleep(delayMs)
				if (await inTargetOrg()) return true
			}
			return false
		}

		const moveKnownMember = async (): Promise<boolean> => {
			if (!knownMemberId) return false
			try {
				await this.withParentOrgAuthRetry(parentToken =>
					this.moveOrganizationMemberWithToken(parentToken, {
						memberId: knownMemberId,
						organizationId: numericOrgId,
						role,
					})
				)
				return true
			} catch (err) {
				this.log.warn(
					`DC move known member id=${knownMemberId} for ${email} failed: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
				return false
			}
		}

		const autoJoinIntoTarget = async (): Promise<boolean> => {
			try {
				const joined = await this.withParentOrgAuthRetry(async parentToken =>
					this.autoJoinMemberInOrganization({
						token: parentToken,
						email: args.email.trim(),
						firstName: args.firstName.trim(),
						lastName: args.lastName.trim(),
						role,
						organizationId: numericOrgId,
					})
				)
				if (await inTargetOrg()) return true
				const joinedId = joined.memberId?.trim()
				if (joinedId) {
					try {
						await this.withParentOrgAuthRetry(parentToken =>
							this.moveOrganizationMemberWithToken(parentToken, {
								memberId: joinedId,
								organizationId: numericOrgId,
								role,
							})
						)
						return true
					} catch (err) {
						this.log.warn(
							`DC move after target auto-join id=${joinedId} for ${email} failed: ${
								err instanceof Error ? err.message : String(err)
							}`
						)
					}
				}
				return joined.alreadyMember || Boolean(joinedId)
			} catch (err) {
				this.log.warn(
					`DC auto-join into target org ${numericOrgId} for ${email} failed: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
				return false
			}
		}

		// Parent auto-join puts the email on the parent org — POST sub-org members then fails
		// with "already exist in another organization". Move the known id first.
		if (knownMemberId && (await moveKnownMember())) return

		await this.withSubOrgAuthRetry(liveUuid, numericOrgId, async token => {
			let directAddErr: unknown
			try {
				await this.addMemberToDoconchainSubOrganizationWithToken(token, {
					email: args.email.trim(),
					firstName: args.firstName.trim(),
					lastName: args.lastName.trim(),
					role,
					subOrganizationUuid: liveUuid,
					numericOrganizationId: numericOrgId,
					organizationName: live?.name,
					organizationType: live?.type,
				})
				return
			} catch (addErr) {
				directAddErr = addErr
				const fallbackAction = isDoconchainExistingOrganizationEmailError(addErr)
					? "will try moving existing organization member"
					: "skipping organization-member fallback"
				this.log.warn(
					`DC add sub-org member failed for ${email}; ${fallbackAction}: ${
						addErr instanceof Error ? addErr.message : String(addErr)
					}`
				)
			}

			if (isDoconchainExistingOrganizationEmailError(directAddErr)) {
				if (await moveKnownMember()) return
				const moved = await this.withParentOrgAuthRetry(parentToken =>
					this.moveExistingOrganizationMemberToSubOrg(
						parentToken,
						email,
						numericOrgId,
						role,
						knownMemberId
					)
				)
				if (moved) return
				if (await autoJoinIntoTarget()) {
					if (await inTargetOrg()) return
					if (await waitUntilInTargetOrg()) return
				}
			}
			if (await inTargetOrg()) return
			if (await waitUntilInTargetOrg()) return
			if (isDoconchainExistingOrganizationEmailError(directAddErr)) {
				this.log.warn(
					`DC ${email} belongs to an organization outside the parent org tree; cannot add or move`
				)
				throw new DoconchainEmailInForeignOrganizationError(email)
			}
			if (directAddErr instanceof Error) throw directAddErr
			throw new Error(`Failed to add ${email} to the sub-organization`)
		})
	}

	private async moveExistingOrganizationMemberToSubOrg(
		token: string,
		email: string,
		organizationId: string,
		role: string,
		knownMemberId?: string | null
	): Promise<boolean> {
		const { ids } = await this.collectMemberIdsForMove(token, email, knownMemberId ?? null)
		if (ids.length === 0) {
			this.log.warn(
				`DC duplicate email ${email} was not found in the parent roster or via member-token lookup`
			)
			return false
		}
		let lastErr: unknown
		for (const memberId of ids) {
			try {
				await this.moveOrganizationMemberWithToken(token, {
					memberId,
					organizationId,
					role,
				})
				return true
			} catch (err) {
				lastErr = err
				this.log.warn(
					`DC move member id=${memberId} for ${email} failed: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			}
		}
		if (lastErr) {
			this.log.warn(
				`DC could not move ${email} into organization ${organizationId} after ${ids.length} member id(s)`
			)
		}
		return false
	}

	private async collectMemberIdsForMove(
		token: string,
		email: string,
		joinedMemberId: string | null
	): Promise<{ ids: string[]; foundInRoster: boolean }> {
		const ids: string[] = []
		const add = (value: string | null | undefined) => {
			const id = value?.trim()
			if (!id || ids.includes(id)) return
			ids.push(id)
		}
		add(joinedMemberId)

		// Prefer parent roster when the email is still listed there (parent / searchable).
		const row = await this.findOrganizationMemberRowByEmailWithRetry(token, email)
		if (row) {
			for (const id of this.extractMoveMemberIdsFromRow(row)) add(id)
		}

		// A parent-org token cannot list a user who currently belongs to another
		// organization. Mint their token and resolve the movable membership id.
		if (ids.length === 0) {
			const mintAttempts: Array<{ forceParentCredentials?: boolean }> = [
				{},
				{ forceParentCredentials: true },
			]
			for (const mintOpts of mintAttempts) {
				try {
					const memberToken = await this.getAccessToken(email, {
						allowMock: false,
						allowOrgFallback: false,
						preferGenerated: true,
						...mintOpts,
					})
					const memberRows = await this.fetchOrganizationMemberRowsWithToken(memberToken)
					const memberRow = memberRows.find(row => this.recordMentionsEmail(row, email))
					if (memberRow) {
						for (const id of this.extractMoveMemberIdsFromRow(memberRow)) add(id)
					}
					if (ids.length > 0) break
				} catch (err) {
					this.log.warn(
						`DC member-token lookup failed for ${email}${
							mintOpts.forceParentCredentials ? " (parent credentials)" : ""
						}: ${err instanceof Error ? err.message : String(err)}`
					)
				}
			}
		}

		// Last resort: scan sibling DocOnChain sub-orgs for a membership row we can move.
		if (ids.length === 0) {
			try {
				const subs = await this.fetchSubOrganizations()
				for (const sub of subs) {
					const uuid = sub.uuid?.trim()
					if (!uuid) continue
					try {
						const members = await this.fetchSubOrganizationMembers(uuid)
						const match = members.find(m => m.email.trim().toLowerCase() === email)
						if (match?.id?.trim()) {
							add(match.id)
							this.log.log(
								`DC found ${email} in sibling sub-org ${uuid.slice(0, 8)}… memberId=${match.id}`
							)
							break
						}
					} catch {
						// skip unreachable sibling lists
					}
				}
			} catch (err) {
				this.log.warn(
					`DC sibling sub-org scan failed for ${email}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			}
		}
		return { ids: preferNumericDoconchainIds(ids), foundInRoster: Boolean(row) }
	}

	private extractMoveMemberIdsFromRow(item: Record<string, unknown>): string[] {
		const nestedMembership =
			this.asRecord(item.pivot) ??
			this.asRecord(item.membership) ??
			this.asRecord(item.organization_member) ??
			this.asRecord(item.organizationMember)
		return preferNumericDoconchainIds(
			[
				this.readStringField(
					item,
					"member_id",
					"memberId",
					"organization_member_id",
					"sub_org_member_id",
					"subOrgMemberId"
				),
				this.readStringField(item, "id"),
				nestedMembership
					? this.readStringField(nestedMembership, "id", "member_id", "memberId")
					: null,
				this.mapOrganizationMemberRow(item).id,
			].filter((id): id is string => Boolean(id))
		)
	}

	private async resolveLiveSubOrganization(
		...keys: Array<string | null | undefined>
	): Promise<DoconchainSubOrganization | null> {
		try {
			return matchLiveSubOrganization(await this.fetchSubOrganizations(), ...keys)
		} catch (err) {
			this.log.warn(
				`Could not list DocOnChain sub-orgs while resolving ${keys.filter(Boolean).join("/")}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
			return null
		}
	}

	/** Move/auto-join require integer `organization_id`; UUIDs 404 as "Organization not found". */
	private async requireNumericOrganizationId(organizationIdOrUuid: string): Promise<string> {
		const raw = organizationIdOrUuid.trim()
		if (isNumericDoconchainId(raw)) return raw
		const live = await this.resolveLiveSubOrganization(raw)
		const numeric = pickNumericDoconchainId(live?.id)
		if (numeric) return numeric
		throw new Error(
			`DocOnChain move requires a numeric organization_id; "${raw.slice(0, 36)}" is not a live sub-organization id`
		)
	}

	private async findOrganizationMemberRowByEmailWithRetry(
		token: string,
		email: string
	): Promise<Record<string, unknown> | null> {
		const delaysMs = [0, 800, 2500]
		for (const delay of delaysMs) {
			if (delay > 0) await sleep(delay)
			const searched = await this.searchOrganizationMemberRowByEmail(token, email)
			if (searched) return searched
			const rows = await this.fetchOrganizationMemberRowsWithToken(token)
			const match = rows.find(row => this.recordMentionsEmail(row, email))
			if (match) {
				this.log.log(`DC parent roster listed ${email} after ${delay}ms (${rows.length} members)`)
				return match
			}
			this.log.warn(`DC parent roster has ${rows.length} members; ${email} not listed yet`)
		}
		return null
	}

	private async searchOrganizationMemberRowByEmail(
		token: string,
		email: string
	): Promise<Record<string, unknown> | null> {
		const normalized = email.trim().toLowerCase()
		const cached = this.organizationMemberSearchCache.get(normalized)
		if (cached && Date.now() < cached.expiresAt) {
			return cached.row
		}

		for (const query of [{ search: normalized }, { email: normalized }, { q: normalized }] as Array<
			Record<string, string>
		>) {
			try {
				const { rows } = await this.fetchOrganizationMembersPageWithToken(token, 1, query)
				const match = rows.find(row => this.recordMentionsEmail(row, normalized))
				if (match) {
					this.log.log(`DC parent roster search listed ${normalized}`)
					this.organizationMemberSearchCache.set(normalized, {
						expiresAt: Date.now() + ORGANIZATION_MEMBER_SEARCH_FOUND_CACHE_MS,
						row: match,
					})
					return match
				}
			} catch (err) {
				this.log.warn(
					`DC parent roster search ${Object.keys(query)[0]} failed: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			}
		}
		this.organizationMemberSearchCache.set(normalized, {
			expiresAt: Date.now() + ORGANIZATION_MEMBER_SEARCH_MISS_CACHE_MS,
			row: null,
		})
		return null
	}

	private recordMentionsEmail(item: Record<string, unknown>, email: string): boolean {
		if (this.mapOrganizationMemberRow(item).email.trim().toLowerCase() === email) return true
		for (const value of Object.values(item)) {
			if (typeof value === "string" && value.trim().toLowerCase() === email) return true
		}
		return false
	}

	async resolveDoconchainUserIdByEmail(email: string): Promise<string | null> {
		const identities = await this.resolveDoconchainIdentitiesByEmail(email)
		return identities.userId ?? identities.clientId
	}

	private async resolveDoconchainIdentitiesByEmail(
		email: string
	): Promise<{ userId: string | null; clientId: string | null }> {
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		const credentials = await resolveDoconchainApiCredentialsForEmail(email)
		const clientKey = credentials?.clientKey
		const clientSecret = credentials?.clientSecret
		if (!baseUrl || !clientKey || !clientSecret) return { userId: null, clientId: null }

		const endpoint = `${baseUrl.replace(/\/$/, "")}/api/v2/generate/token`
		const result = await this.requestGenerateToken(
			endpoint,
			clientKey,
			clientSecret,
			email.trim().toLowerCase()
		)
		if (!result.ok) return { userId: null, clientId: null }
		return this.extractGenerateTokenIdentities(result.json)
	}

	private extractGenerateTokenIdentities(json: unknown): {
		userId: string | null
		clientId: string | null
	} {
		const root = this.asRecord(json)
		if (!root) return { userId: null, clientId: null }
		const data = this.asRecord(root.data) ?? root
		const user = this.asRecord(data.user) ?? this.asRecord(root.user)
		const userId =
			(user
				? this.readStringField(user, "id", "user_id", "userId", "member_id", "memberId")
				: null) || this.readStringField(data, "user_id", "userId", "member_id", "memberId")
		const clientId =
			(user ? this.readStringField(user, "client_id", "clientId") : null) ||
			this.readStringField(data, "client_id", "clientId")
		return { userId, clientId }
	}

	private extractMemberIdFromDoconchainPayload(json: unknown, email: string): string | null {
		const normalized = email.trim().toLowerCase()
		const visit = (node: unknown, depth: number): string | null => {
			if (!node || depth > 6) return null
			if (Array.isArray(node)) {
				for (const item of node) {
					const found = visit(item, depth + 1)
					if (found) return found
				}
				return null
			}
			if (typeof node !== "object") return null
			const rec = node as Record<string, unknown>
			const mapped = this.mapOrganizationMemberRow(rec)
			if (mapped.id && mapped.email.trim().toLowerCase() === normalized) return mapped.id
			if (mapped.id && !mapped.email) {
				// Some payloads return only id for the joined member.
				const onlyEmail =
					this.readStringField(rec, "email") ||
					(this.asRecord(rec.user) ? this.readStringField(this.asRecord(rec.user)!, "email") : null)
				if (!onlyEmail || onlyEmail.trim().toLowerCase() === normalized) return mapped.id
			}
			for (const value of Object.values(rec)) {
				const found = visit(value, depth + 1)
				if (found) return found
			}
			return null
		}
		return visit(json, 0)
	}

	/**
	 * DocOnChain sign-link responses vary by environment (data.link, message.link, signing_url, etc.).
	 */
	private extractDoconchainLinkPayload(json: unknown): string | null {
		if (typeof json === "string" && /^https?:\/\//i.test(json.trim())) return json.trim()

		const pickFromRecord = (rec: Record<string, unknown>): string | null => {
			const keys = [
				"link",
				"url",
				"signing_link",
				"signLink",
				"signingLink",
				"signing_url",
				"signingUrl",
				"href",
				"redirect_url",
				"redirectUrl",
				"magic_link",
				"magicLink",
			]
			for (const k of keys) {
				const v = rec[k]
				if (typeof v === "string" && /^https?:\/\//i.test(v.trim())) return v.trim()
			}
			return null
		}

		if (!json || typeof json !== "object") return null
		const root = json as Record<string, unknown>

		const msg = root.message
		if (typeof msg === "string" && /^https?:\/\//i.test(msg.trim())) return msg.trim()
		if (msg && typeof msg === "object") {
			const m = pickFromRecord(msg as Record<string, unknown>)
			if (m) return m
		}

		const d0 = root.data
		if (d0 && typeof d0 === "object") {
			const d = d0 as Record<string, unknown>
			const m = pickFromRecord(d)
			if (m) return m
			const inner = d.data
			if (inner && typeof inner === "object") {
				const m2 = pickFromRecord(inner as Record<string, unknown>)
				if (m2) return m2
			}
		}

		const top = pickFromRecord(root)
		if (top) return top

		const queue: unknown[] = [json]
		let steps = 0
		while (queue.length && steps < 100) {
			steps++
			const cur = queue.shift()
			if (typeof cur === "string" && /^https?:\/\//i.test(cur.trim())) return cur.trim()
			if (cur && typeof cur === "object" && !Array.isArray(cur)) {
				for (const v of Object.values(cur as Record<string, unknown>)) {
					if (v && (typeof v === "object" || typeof v === "string")) queue.push(v)
				}
			} else if (Array.isArray(cur)) {
				for (const v of cur) {
					if (v && (typeof v === "object" || typeof v === "string")) queue.push(v)
				}
			}
		}
		return null
	}

	/**
	 * POST /api/v2/projects/:uuid/link/generate?email=… — per-signer signing URL (DocOnChain docs).
	 * Uses the ENP/owner bearer token; `email` query is the recipient signer.
	 */
	async getSignLink(args: { token: string; projectUuid: string; email: string }): Promise<string> {
		const baseUrl = env.DOCONCHAIN_API_URL
		const signerEmail = args.email.trim()
		const projectUuid = args.projectUuid.trim()
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) {
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/sign-mock/${projectUuid}?email=${encodeURIComponent(signerEmail)}`
		}
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			throw new Error(
				`DocOnChain sign-link refused: id is not a create-project slug (…${projectUuid.slice(-12)} len=${projectUuid.length})`
			)
		}

		const url = `${baseUrl.replace(/\/$/, "")}/api/v2/projects/${encodeURIComponent(projectUuid)}/link/generate?email=${encodeURIComponent(signerEmail)}`

		const res = await fetch(url, {
			method: "POST",
			headers: {
				"Authorization": `Bearer ${args.token}`,
				"Accept": "application/json",
				"Content-Type": "application/json",
			},
		})
		const raw = await res.text()
		let json: unknown
		try {
			json = JSON.parse(raw) as unknown
		} catch {
			throw new Error(`DC sign link non-JSON (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (!res.ok) {
			this.log.warn(
				`DC sign link response project=${projectUuid} signer=${signerEmail} status=${res.status} ok=false payloadKeys=${this.payloadKeysForLog(json)}`
			)
			throw new Error(
				`DC sign link ${res.status}: ${typeof json === "object" ? JSON.stringify(json).slice(0, 500) : raw.slice(0, 400)}`
			)
		}

		const link = this.extractDoconchainLinkPayload(json)
		if (!link) {
			this.log.warn(
				`DC sign link response project=${projectUuid} signer=${signerEmail} status=${res.status} ok=true linkFound=false payloadKeys=${this.payloadKeysForLog(json)}`
			)
			throw new Error(`DC sign link missing in response: ${JSON.stringify(json).slice(0, 600)}`)
		}

		const summary = describeDoconchainUrlForLog(link)
		this.log.log(
			`DC sign link response project=${projectUuid} signer=${signerEmail} status=${res.status} ok=true linkFound=true host=${summary.host} path=${summary.path} isShort=${summary.isShort} hasApiTrue=${summary.hasApiTrue} hasToken=${summary.hasToken} userType=${summary.userType ?? "none"} signerRole=${summary.signerRole ?? "none"} dcStatus=${summary.status ?? "none"} payloadKeys=${this.payloadKeysForLog(json)} url=${summary.url}`
		)
		return link
	}

	/**
	 * Browser-ready signing URL: return the raw DC short link — never follow redirects server-side
	 * (one-time token) and do not mutate query params (added signers hang on "SIGNING IN PROGRESS…").
	 */
	async getSignLinkForBrowser(args: {
		token: string
		projectUuid: string
		email: string
	}): Promise<string> {
		return this.getSignLink(args)
	}

	/**
	 * Expand a one-time `link.doconchain.com/…` URL via GET + `redirect: manual`.
	 * Used only for diagnostics — plot flow opens the short link in the browser instead.
	 */
	async expandDoconchainShortPlotLinkOnce(shortLink: string): Promise<string> {
		const trimmed = shortLink.trim()
		let host = ""
		try {
			host = new URL(trimmed).hostname
		} catch {
			throw new Error("Invalid DocOnChain short plot link")
		}
		if (host !== "link.doconchain.com") {
			return trimmed
		}

		const res = await fetch(trimmed, {
			method: "GET",
			redirect: "manual",
			headers: {
				Accept: "text/html,application/json,*/*",
			},
		})
		const locHdr = res.headers.get("location")?.trim()
		if (locHdr) {
			let abs: string | undefined
			if (/^https?:\/\//i.test(locHdr)) {
				abs = locHdr
			} else if (locHdr.startsWith("//")) {
				abs = `https:${locHdr}`
			} else if (locHdr.startsWith("/")) {
				// Short-link CDN redirects are path-only; resolve against the DocOnChain app host.
				const app = (env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com").replace(/\/$/, "")
				abs = `${app}${locHdr}`
			} else {
				abs = this.absolutizeDcLocation(new URL(trimmed).origin, locHdr)
			}
			if (abs?.startsWith("http")) {
				this.logDcVerbose(
					`DC short plot link expanded → ${new URL(abs).origin}${new URL(abs).pathname}`
				)
				return abs
			}
		}

		const raw = await res.text().catch(() => "")
		if (raw) {
			try {
				const json = JSON.parse(raw) as unknown
				const fromJson = this.extractDoconchainLinkPayload(json)
				if (fromJson?.startsWith("http")) return fromJson
			} catch {
				/* not JSON */
			}
		}

		throw new Error(
			`Could not expand DocOnChain short plot link (${res.status}): ${raw.slice(0, 200) || "no Location"}`
		)
	}

	/**
	 * POST /api/v2/projects/:uuid/link?user_type=ENTERPRISE_API — edit draft / plot signature fields.
	 * Uses the ENP (project owner) bearer token. Returns a one-time short link; open it in the
	 * browser (do not expand server-side).
	 */
	async getEditDraftProjectLink(args: { token: string; projectUuid: string }): Promise<string> {
		const baseUrl = env.DOCONCHAIN_API_URL
		const projectUuid = args.projectUuid.trim()
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) {
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/plot-mock/${projectUuid}`
		}
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			throw new Error(
				`DocOnChain plot-link refused: id is not a create-project slug (…${projectUuid.slice(-12)} len=${projectUuid.length})`
			)
		}

		const url = `${baseUrl.replace(/\/$/, "")}/api/v2/projects/${encodeURIComponent(projectUuid)}/link?user_type=ENTERPRISE_API`

		const res = await fetch(url, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${args.token}`,
				Accept: "application/json",
			},
		})
		const raw = await res.text()
		let json: unknown
		try {
			json = JSON.parse(raw) as unknown
		} catch {
			throw new Error(`DC plot link non-JSON (${res.status}): ${raw.slice(0, 400)}`)
		}
		if (!res.ok) {
			this.log.warn(
				`DC plot link response project=${projectUuid} status=${res.status} ok=false payloadKeys=${this.payloadKeysForLog(json)}`
			)
			throw new Error(
				`DC plot link ${res.status}: ${typeof json === "object" ? JSON.stringify(json).slice(0, 500) : raw.slice(0, 400)}`
			)
		}

		const link = this.extractDoconchainLinkPayload(json)
		if (!link) {
			this.log.warn(
				`DC plot link response project=${projectUuid} status=${res.status} ok=true linkFound=false payloadKeys=${this.payloadKeysForLog(json)}`
			)
			throw new Error(`DC plot link missing in response: ${JSON.stringify(json).slice(0, 600)}`)
		}

		const summary = describeDoconchainUrlForLog(link)
		this.log.log(
			`DC plot link response project=${projectUuid} status=${res.status} ok=true linkFound=true host=${summary.host} path=${summary.path} isShort=${summary.isShort} hasApiTrue=${summary.hasApiTrue} hasToken=${summary.hasToken} userType=${summary.userType ?? "none"} signerRole=${summary.signerRole ?? "none"} dcStatus=${summary.status ?? "none"} payloadKeys=${this.payloadKeysForLog(json)} url=${summary.url}`
		)
		return link
	}

	private extractVaultDocumentUrl(item: Record<string, unknown>): string | undefined {
		const keys = [
			"sealed_pdf_url",
			"sealedPdfUrl",
			"notarized_file_url",
			"notarizedFileUrl",
			"sealed_document_url",
			"sealedDocumentUrl",
			"notarized_document_url",
			"notarizedDocumentUrl",
			"final_pdf_url",
			"finalPdfUrl",
			"signed_pdf_url",
			"signedPdfUrl",
			"signed_file_url",
			"signedFileUrl",
			"download_url",
			"downloadUrl",
			"document_url",
			"documentUrl",
			"document_link",
			"documentLink",
			"pdf_url",
			"pdfUrl",
			"url",
			"file_url",
			"fileUrl",
			"preview_url",
			"previewUrl",
		] as const
		const fromKeys: string[] = []
		for (const k of keys) {
			const v = item[k]
			if (typeof v === "string" && v.trim().startsWith("http")) fromKeys.push(v.trim())
		}
		const nestedUrlKeys = [
			"file_url",
			"fileUrl",
			"url",
			"download_url",
			"downloadUrl",
			"href",
			"link",
			"signed_pdf_url",
			"signedPdfUrl",
			"path",
			"file_path",
			"filePath",
		] as const
		const pickFromObjectArray = (arr: unknown): string | undefined => {
			if (!Array.isArray(arr)) return undefined
			const urls: string[] = []
			for (const raw of arr) {
				if (!raw || typeof raw !== "object") continue
				const o = raw as Record<string, unknown>
				for (const k of nestedUrlKeys) {
					const u = o[k]
					if (typeof u === "string" && u.trim().startsWith("http")) urls.push(u.trim())
				}
			}
			return this.pickPreferredVaultPdfUrl(urls)
		}
		const fromFilesNotarized = this.extractPdfUrlFromDcFilesByTypePriority(
			item.files,
			DC_NOTARIZED_FILE_TYPE_PRIORITY
		)
		const fromFilesGeneral = this.extractPdfUrlFromDcFilesByTypePriority(
			item.files,
			DC_GENERAL_FILE_TYPE_PRIORITY
		)
		const fromContents = pickFromObjectArray(item.contents)
		const fromKeysPreferred = this.pickPreferredVaultPdfUrl(fromKeys)
		const flat = this.pickPreferredVaultPdfUrl([
			fromFilesNotarized,
			fromFilesGeneral,
			fromKeysPreferred,
			fromContents,
		])
		if (flat) return flat

		const actionUrls: string[] = []
		const actions = item.actions
		if (Array.isArray(actions)) {
			for (const a of actions) {
				if (typeof a === "string" && a.trim().startsWith("http")) actionUrls.push(a.trim())
				if (!a || typeof a !== "object") continue
				const o = a as Record<string, unknown>
				const u = o.url ?? o.link ?? o.href ?? o.download_url ?? o.downloadUrl ?? o.path
				if (typeof u === "string" && u.trim().startsWith("http")) actionUrls.push(u.trim())
			}
		}
		return this.pickPreferredVaultPdfUrl(actionUrls)
	}

	private absolutizeVaultPath(apiRoot: string, s: string): string | undefined {
		const t = s.trim()
		if (/^https?:\/\//i.test(t)) return t
		if (t.startsWith("//")) return `https:${t}`
		if (t.startsWith("/") && t.length > 2) {
			return `${apiRoot.replace(/\/$/, "")}${t}`
		}
		return undefined
	}

	/** Breadth-first search for an https URL (nested `data`, `message`, arrays). */
	private extractVaultDocumentUrlDeep(
		root: unknown,
		maxDepth = 8,
		apiRoot?: string
	): string | undefined {
		const queue: { v: unknown; d: number }[] = [{ v: root, d: 0 }]
		const seen = new Set<unknown>()
		while (queue.length) {
			const cur = queue.shift()!
			const { v, d } = cur
			if (d > maxDepth || v === null || v === undefined) continue
			if (typeof v === "string") {
				const t = v.trim()
				if (t.startsWith("http")) return t
				if (apiRoot) {
					const abs = this.absolutizeVaultPath(apiRoot, t)
					if (abs?.startsWith("http")) return abs
				}
				continue
			}
			if (typeof v !== "object") continue
			if (seen.has(v)) continue
			seen.add(v)
			if (Array.isArray(v)) {
				for (const el of v) queue.push({ v: el, d: d + 1 })
				continue
			}
			const flat = this.extractVaultDocumentUrl(v as Record<string, unknown>)
			if (flat) return flat
			for (const val of Object.values(v as Record<string, unknown>)) {
				if (val && (typeof val === "object" || typeof val === "string"))
					queue.push({ v: val, d: d + 1 })
			}
		}
		return undefined
	}

	/** DC vault list/detail `project_uuid` — same logical project as `doconchainProjectUuid` (may differ only by whitespace). */
	private vaultRowProjectUuid(row: Record<string, unknown>): string | undefined {
		const pick = (r: Record<string, unknown>): string | undefined => {
			const pu =
				r.project_uuid ??
				r.projectUuid ??
				r.doconchain_project_uuid ??
				r.doconchainProjectUuid ??
				r.project_id ??
				r.projectId
			return typeof pu === "string" && pu.trim() ? pu.trim() : undefined
		}
		const top = pick(row)
		if (top) return top
		const nested = row.data
		if (nested && typeof nested === "object" && !Array.isArray(nested)) {
			return pick(nested as Record<string, unknown>)
		}
		return undefined
	}

	/** Vault **list/detail** row id (`data[].uuid`). Used only for DC vault HTTP paths — do not persist as `doconchainProjectUuid`. */
	private vaultRowVaultItemUuid(row: Record<string, unknown>): string | undefined {
		const u = row.uuid
		return typeof u === "string" && u.trim() ? u.trim() : undefined
	}

	/** DC short ref ids are often compared case-insensitively; full UUIDs are normalized the same way. */
	private vaultIdsEquivalent(a: string, b: string): boolean {
		const x = a.trim()
		const y = b.trim()
		if (x === y) return true
		return x.toLowerCase() === y.toLowerCase()
	}

	/**
	 * Compare list `project_uuid` to stored create-project ref, allowing a **single leading-character drift** on short refs (e.g. list `wfY…` vs DB `fY…`).
	 * Not used for full dashed UUIDs where an off-by-one prefix would be unsafe.
	 */
	private vaultProjectUuidRefsEquivalent(listProjectUuid: string, storedWant: string): boolean {
		if (this.vaultIdsEquivalent(listProjectUuid, storedWant)) return true
		const a = listProjectUuid.trim()
		const b = storedWant.trim()
		const shortRef = (s: string) => s.length > 0 && s.length <= 36 && !s.includes("-")
		if (!shortRef(a) || !shortRef(b)) return false
		if (a.length === b.length + 1 && a.length >= 4 && this.vaultIdsEquivalent(a.slice(1), b))
			return true
		if (b.length === a.length + 1 && b.length >= 4 && this.vaultIdsEquivalent(a, b.slice(1)))
			return true
		return false
	}

	/**
	 * Whether a vault **list** row belongs to the stored create-project / lookup id.
	 * DocOnChain docs describe `GET /vault/items/{uuid}` as “project uuid”, but list rows often need matching on **`project_uuid`**, or the row’s own **`uuid`**, or **`id`** (stringified) before remapping to the list row `uuid` for a second detail call.
	 */
	private vaultStoredIdMatchesVaultListRow(
		storedProjectId: string,
		row: Record<string, unknown>
	): boolean {
		const want = storedProjectId.trim()
		if (!want) return false
		const pu = this.vaultRowProjectUuid(row)
		const vu = this.vaultRowVaultItemUuid(row)
		if (pu && this.vaultProjectUuidRefsEquivalent(pu, want)) return true
		if (vu && this.vaultIdsEquivalent(vu, want)) return true
		const nid = row.id
		if (nid !== undefined && nid !== null && this.vaultIdsEquivalent(String(nid), want)) return true
		return false
	}

	/**
	 * Path segments for `GET …/vault/items/{segment}/download` probes only.
	 * Staging often binds **download** to the **vault list row** `uuid` or numeric `id`; try those before the create-project ref.
	 */
	private buildVaultItemDownloadSlugs(
		storedProjectUuid: string,
		row: Record<string, unknown>
	): string[] {
		const out: string[] = []
		const add = (s: string | undefined) => {
			const t = s?.trim()
			if (t && !out.includes(t)) out.push(t)
		}
		add(this.vaultRowVaultItemUuid(row))
		const id = row.id
		if (id !== undefined && id !== null) {
			const s = String(id).trim()
			if (s.length > 0) add(s)
		}
		add(storedProjectUuid)
		const rowPu = this.vaultRowProjectUuid(row)
		if (rowPu) add(rowPu)
		return out
	}

	/**
	 * Only treat as sealed when status is explicitly “done” (missing/null = still processing — sealing often lags).
	 */
	private vaultItemStrictlyCompleted(item: Record<string, unknown>): boolean {
		const raw = item.status
		if (raw === undefined || raw === null) return false
		const s = String(raw).trim().toLowerCase().replace(/\s+/g, "_")
		const ok = new Set([
			"completed",
			"complete",
			"signed",
			"finalized",
			"closed",
			"done",
			"success",
			"fully_signed",
			"all_signed",
			"all_signed_complete",
		])
		return ok.has(s)
	}

	private vaultPayloadKeySample(item: Record<string, unknown>, max = 56): string {
		const keys = new Set<string>()
		for (const k of Object.keys(item)) keys.add(k)
		const nested = item.data
		if (nested && typeof nested === "object" && !Array.isArray(nested)) {
			for (const k of Object.keys(nested as Record<string, unknown>)) keys.add(`data.${k}`)
		}
		const contents = item.contents
		if (Array.isArray(contents) && contents[0] && typeof contents[0] === "object") {
			for (const k of Object.keys(contents[0] as Record<string, unknown>))
				keys.add(`contents[0].${k}`)
		}
		return [...keys].slice(0, max).sort().join(", ")
	}

	/** Paste-friendly blob between BEGIN/END so Turbo/Nest terminals can select/copy one vault row JSON. */
	private logVaultRowJsonBlock(
		tag: string,
		projectUuid: string,
		row: Record<string, unknown>
	): void {
		if (env.DOCONCHAIN_VERBOSE_LOGS !== "true") return
		const tail = projectUuid.length <= 14 ? projectUuid : `…${projectUuid.slice(-14)}`
		let json: string
		try {
			json = JSON.stringify(row, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2)
		} catch {
			json = JSON.stringify(
				{ keys: Object.keys(row), error: "JSON.stringify failed" },
				undefined,
				2
			)
		}
		const max = 48_000
		if (json.length > max) {
			json = `${json.slice(0, max)}\n… truncated (${json.length} chars → ${max})`
		}
		this.log.warn(
			`${tag}: vault row JSON (copy lines between BEGIN and END)\nDC_VAULT_ROW_JSON_BEGIN tag=${tag} project=${tail}\n${json}\nDC_VAULT_ROW_JSON_END`
		)
	}

	private logVaultMissingUrl(
		kind: string,
		projectUuid: string,
		row: Record<string, unknown>,
		opts?: { dumpFullJson?: boolean }
	): void {
		const tail = projectUuid.length <= 14 ? projectUuid : `…${projectUuid.slice(-14)}`
		this.logVaultDiagOnce(
			`vault-missing-url:${tail}`,
			`${kind}: no HTTPS PDF URL (${tail}) keys=${this.vaultPayloadKeySample(row)}`,
			"warn"
		)
		if (opts?.dumpFullJson) {
			const tag = kind.replace(/^DC vault\s+/i, "vault").replace(/\s+/g, "_")
			this.logVaultRowJsonBlock(tag, projectUuid, row)
		}
	}

	/**
	 * Debug: which code path produced the HTTPS PDF (interim “signed” vs sealed notarial often differs by endpoint).
	 * Search logs for `[DocOnChain notarized PDF resolved]`.
	 */
	private logResolvedNotarizedPdf(
		resolutionSource: string,
		projectUuid: string,
		signedPdfUrl: string,
		vaultRow?: Record<string, unknown>
	): void {
		const tail = projectUuid.length <= 14 ? projectUuid : `…${projectUuid.slice(-14)}`
		let host = ""
		let pathSample = ""
		try {
			const u = new URL(signedPdfUrl)
			host = u.hostname
			pathSample = `${u.pathname}${u.search}`.replace(/\s+/g, " ").slice(0, 220)
		} catch {
			pathSample = "(invalid-url)"
		}
		let rowDigest = ""
		if (vaultRow && typeof vaultRow === "object") {
			const pick = (k: string) => {
				const v = vaultRow[k]
				if (v === undefined || v === null) return ""
				return `${k}=${String(v).slice(0, 100)}`
			}
			rowDigest = [
				pick("status"),
				pick("name"),
				pick("file_name"),
				pick("fileName"),
				pick("type"),
				pick("document_type"),
				pick("category"),
				pick("category_name"),
				pick("reference_number"),
			]
				.filter(Boolean)
				.join(" ")
		}
		this.log.log(
			`[DocOnChain notarized PDF resolved] source=${resolutionSource} project=${tail} urlHost=${host} urlPathSample=${pathSample}${rowDigest ? ` ${rowDigest}` : ""}`
		)
	}

	/**
	 * Staging `GET …/projects/{uuid}` often returns `file-reference-*-Original.pdf` (pre-notarial seal).
	 * Sealed output is usually on vault download or a non-`-Original` object key.
	 */
	private isLikelyPreSealVaultPdfUrl(url: string): boolean {
		const t = url.trim()
		if (!t) return false
		let path = t
		try {
			path = new URL(t).pathname
		} catch {
			/* use raw */
		}
		const p = path.toLowerCase()
		if (/-original\.pdf$/i.test(p) || /-original\.pdf[?#]/i.test(p)) return true
		if (/\/original(?:\/|$)/i.test(p)) return true
		if (p.includes("pre_seal") || p.includes("pre-seal") || p.includes("presign")) return true
		return false
	}

	private pickPreferredVaultPdfUrl(candidates: Array<string | undefined>): string | undefined {
		const urls = [
			...new Set(
				candidates
					.filter((u): u is string => typeof u === "string" && u.trim().startsWith("http"))
					.map(u => u.trim())
			),
		]
		if (urls.length === 0) return undefined
		return urls.find(u => !this.isLikelyPreSealVaultPdfUrl(u)) ?? urls[0]
	}

	/**
	 * `file-reference-*-BXQ.pdf` and similar: all parties signed on DocOnChain but **no notarial seal** yet.
	 * Prefer `files[].type` = `Document Completed` instead (legacy vault/project pick order).
	 */
	private isLikelyInterimSignedWithoutNotarialSeal(url: string): boolean {
		if (this.isLikelyPreSealVaultPdfUrl(url)) return true
		let path = url.trim()
		try {
			path = new URL(url).pathname
		} catch {
			/* use raw */
		}
		const p = path.toLowerCase()
		// Sealed vault S3 keys — not sign-only `OriginalWithSignature` (validated via PDF bytes instead).
		if (/documentcompleted|document[.\-_]?completed|-protect\.pdf/.test(p)) {
			return false
		}
		if (/originalwithsignature|withsignatureandqr/.test(p)) {
			return true
		}
		if (!p.includes("file-reference-")) return false
		// Staging S3 keys use `DocumentCompleted` / `-Protect.pdf` (no dot/hyphen between words).
		if (
			/notari|notarized|sealed|certification|document[.\-_]?completed|documentcompleted|-protect\.pdf/.test(
				p
			)
		)
			return false
		return true
	}

	/** Pick HTTPS URL from DocOnChain `files[]` using `type` labels (see {@link DC_NOTARIZED_FILE_TYPE_PRIORITY}). */
	private extractPdfUrlFromDcFilesByTypePriority(
		files: unknown,
		typePriority: readonly string[]
	): string | undefined {
		if (!Array.isArray(files)) return undefined
		const byType = new Map<string, string>()
		for (const raw of files) {
			if (!raw || typeof raw !== "object") continue
			const f = raw as Record<string, unknown>
			const ft = String(f.type ?? f.file_type ?? f.fileType ?? "").trim()
			const u =
				(typeof f.url === "string" && f.url) ||
				(typeof f.file_url === "string" && f.file_url) ||
				(typeof f.fileUrl === "string" && f.fileUrl)
			if (ft && typeof u === "string" && u.trim().startsWith("http")) {
				byType.set(ft, u.trim())
			}
		}
		for (const t of typePriority) {
			const hit = byType.get(t)
			if (hit) return hit
		}
		return undefined
	}

	/** Vault detail / list row: notarized file types, then top-level `url` (DC vault spec: sealed PDF on `data.url`). */
	private extractNotarizedPdfUrlFromVaultRecord(
		record: Record<string, unknown>
	): string | undefined {
		const fromFiles = this.extractPdfUrlFromDcFilesByTypePriority(
			record.files,
			DC_NOTARIZED_FILE_TYPE_PRIORITY
		)
		if (fromFiles) return fromFiles

		if (this.vaultItemStrictlyCompleted(record)) {
			const fromCompletedVault = this.extractPdfUrlFromDcFilesByTypePriority(
				record.files,
				DC_VAULT_COMPLETED_FILE_TYPE_PRIORITY
			)
			if (fromCompletedVault) return fromCompletedVault
			const topUrl = typeof record.url === "string" ? record.url.trim() : ""
			if (topUrl.startsWith("http") && !this.isLikelyPreSealVaultPdfUrl(topUrl)) {
				return topUrl
			}
		}

		const topUrl = typeof record.url === "string" ? record.url.trim() : ""
		if (topUrl.startsWith("http") && !this.isLikelyInterimSignedWithoutNotarialSeal(topUrl)) {
			return topUrl
		}
		return undefined
	}

	/** Poll-friendly: vault metadata exposes a `Document Completed` / certification file. */
	async isVaultNotarizedFilePublished(args: {
		token: string
		projectUuid: string
	}): Promise<boolean> {
		const baseUrl = env.DOCONCHAIN_API_URL
		const projectUuid = args.projectUuid.trim()
		if (!baseUrl?.trim() || !projectUuid || args.token.startsWith("mock_dc_token_")) {
			return false
		}

		const probeCached = this.vaultPublishProbeCache.get(projectUuid)
		if (probeCached && Date.now() < probeCached.until) {
			return probeCached.published
		}

		const root = baseUrl.replace(/\/$/, "")
		try {
			const readDetail = async (row?: Record<string, unknown>): Promise<boolean> => {
				const res = await this.vaultDetailFetch(args.token, root, projectUuid, row)
				if (!res.ok) return false
				const data = this.parseVaultDetailData(await res.text())
				if (!data) return false
				return Boolean(
					this.extractPdfUrlFromDcFilesByTypePriority(data.files, DC_NOTARIZED_FILE_TYPE_PRIORITY)
				)
			}

			if (await readDetail()) {
				this.vaultPublishProbeCache.set(projectUuid, {
					until: Date.now() + VAULT_PUBLISH_PROBE_COOLDOWN_MS,
					published: true,
				})
				return true
			}

			const hit = await this.findVaultListRowForCreateProjectId(args.token, baseUrl, projectUuid, 3)
			if (!hit) {
				this.vaultPublishProbeCache.set(projectUuid, {
					until: Date.now() + VAULT_PUBLISH_PROBE_COOLDOWN_MS,
					published: false,
				})
				return false
			}
			const published = await readDetail(hit.row)
			this.vaultPublishProbeCache.set(projectUuid, {
				until: Date.now() + VAULT_PUBLISH_PROBE_COOLDOWN_MS,
				published,
			})
			return published
		} catch {
			this.vaultPublishProbeCache.set(projectUuid, {
				until: Date.now() + VAULT_PUBLISH_PROBE_COOLDOWN_MS,
				published: false,
			})
			return false
		}
	}

	/** Project GET: only notarized types — never the first generic `file-reference-*` (often sign-only). */
	private extractNotarizedPdfUrlFromProjectRecord(
		record: Record<string, unknown>
	): string | undefined {
		return this.extractPdfUrlFromDcFilesByTypePriority(
			record.files,
			DC_NOTARIZED_FILE_TYPE_PRIORITY
		)
	}

	/**
	 * Unwraps DocOnChain “Get Specific Project In Vault” body: `{ message, data: { … }, meta }`.
	 * Canonical HTTPS PDF fields on `data` include `url` and `files[].file_url` (see {@link extractVaultDocumentUrl}).
	 * Staging sometimes returns `data` as a **single-element array** or omits nested `url` while the envelope still contains a link elsewhere.
	 */
	private parseVaultDetailData(bodyText: string): Record<string, unknown> | null {
		try {
			const j = JSON.parse(bodyText) as { data?: unknown }
			const d = j.data
			if (Array.isArray(d) && d[0] && typeof d[0] === "object" && !Array.isArray(d[0])) {
				return d[0] as Record<string, unknown>
			}
			if (d && typeof d === "object" && !Array.isArray(d)) return d as Record<string, unknown>
		} catch {
			return null
		}
		return null
	}

	/** Deep-scan entire Get Specific JSON (including `meta`, siblings of `data`) for an https PDF link. */
	private extractHttpsPdfFromVaultDetailJsonBody(
		bodyText: string,
		vaultPublicRoot: string
	): string | undefined {
		try {
			const parsed = JSON.parse(bodyText) as unknown
			const hit = this.extractVaultDocumentUrlDeep(parsed, 12, vaultPublicRoot)
			if (!hit?.startsWith("http")) return undefined
			if (
				this.isLikelyPreSealVaultPdfUrl(hit) ||
				this.isLikelyInterimSignedWithoutNotarialSeal(hit)
			) {
				return undefined
			}
			return hit
		} catch {
			return undefined
		}
	}

	private isSealedNotarizedPdfUrl(url: string): boolean {
		return (
			url.trim().startsWith("http") &&
			!this.isLikelyPreSealVaultPdfUrl(url) &&
			!this.isLikelyInterimSignedWithoutNotarialSeal(url)
		)
	}

	/**
	 * `GET /my/projects/{uuid}` (enterprise API), `/api/v2/projects/{uuid}`, or legacy `/projects/...` —
	 * staging often omits `url` on vault detail but still exposes the sealed file on the project resource.
	 */
	private async tryFetchSignedPdfUrlFromProjectGet(
		token: string,
		apiBaseUrl: string,
		projectUuid: string
	): Promise<string | undefined> {
		if (!projectUuid.trim() || shouldSkipDoconchainProjectHttp(projectUuid)) return undefined
		const vaultRoot = this.doconchainVaultListHostRoot(apiBaseUrl)
		for (const url of this.buildDoconchainProjectGetCandidateUrls(apiBaseUrl, projectUuid)) {
			let res: Response
			try {
				res = await fetch(url, {
					headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
				})
			} catch {
				continue
			}
			if (!res.ok) continue
			let raw: string
			try {
				raw = await res.text()
			} catch {
				continue
			}
			let parsed: unknown
			try {
				parsed = JSON.parse(raw) as unknown
			} catch {
				continue
			}
			const record = this.extractProjectGetRecord(parsed)
			if (!record) continue
			const fromNotarizedTypes = this.extractNotarizedPdfUrlFromProjectRecord(record)
			if (fromNotarizedTypes?.startsWith("http")) return fromNotarizedTypes
			const typePriority = this.isDoconchainProjectRecordCompleted(record)
				? DC_VAULT_COMPLETED_FILE_TYPE_PRIORITY
				: DC_GENERAL_FILE_TYPE_PRIORITY
			const fromGeneralTypes = this.extractPdfUrlFromDcFilesByTypePriority(
				record.files,
				typePriority
			)
			const fromRecord =
				fromGeneralTypes ??
				this.extractVaultDocumentUrlDeep(record, 10, vaultRoot) ??
				this.extractVaultDocumentUrl(record)
			const fromTree = this.extractVaultDocumentUrlDeep(parsed, 12, vaultRoot)
			const picked = this.pickPreferredVaultPdfUrl([fromRecord, fromTree])
			if (picked?.startsWith("http")) return picked
			if (this.isDoconchainProjectRecordCompleted(record)) {
				const topUrl = typeof record.url === "string" ? record.url.trim() : ""
				if (topUrl.startsWith("http") && !this.isLikelyPreSealVaultPdfUrl(topUrl)) {
					return topUrl
				}
			}
		}
		return undefined
	}

	/**
	 * `GET /my/projects/{uuid}` (enterprise API), `/api/v2/projects/{uuid}`, or legacy `/projects/...` —
	 * project status, completion time, signers. Used when populating the notarial registry on meeting end.
	 */
	async getProjectDetails(args: {
		token: string
		projectUuid: string
		/** Skip the short-lived in-memory cache (e.g. when reading a freshly applied signature). */
		bypassCache?: boolean
	}): Promise<DoconchainProjectDetailsSnapshot | null> {
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid) return null
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			this.log.warn(
				`DC getProjectDetails skipped: id is not a create-project slug (…${projectUuid.slice(-12)} len=${projectUuid.length})`
			)
			return null
		}

		const missUntil = this.projectGetMissUntil.get(projectUuid) ?? 0
		if (!args.bypassCache && Date.now() < missUntil) {
			return null
		}

		const cacheKey = projectUuid
		if (!args.bypassCache) {
			const cached = this.projectDetailsCache.get(cacheKey)
			if (cached && Date.now() < cached.expiresAt) {
				return cached.details
			}
		}

		const parsed = await this.fetchProjectGetJson(args.token, projectUuid, {
			bypassMissCooldown: args.bypassCache === true,
		})
		const details = parsed ? parseDoconchainProjectDetailsBody(parsed) : null
		if (!details) {
			this.projectGetMissUntil.set(projectUuid, Date.now() + PROJECT_GET_MISS_COOLDOWN_MS)
		} else {
			this.projectGetMissUntil.delete(projectUuid)
		}
		this.projectDetailsCache.set(cacheKey, {
			expiresAt: Date.now() + PROJECT_DETAILS_CACHE_MS,
			details,
		})
		return details
	}

	/**
	 * Download a DocOnChain signer `signature` image URL into a data URL for durable ENB storage.
	 */
	async fetchSignatureImageAsDataUrl(signatureUrl: string): Promise<string | null> {
		const url = signatureUrl.trim()
		if (!url.startsWith("http")) return null
		try {
			const res = await fetch(url, { headers: { Accept: "image/*,*/*" } })
			if (!res.ok) return null
			const buf = Buffer.from(await res.arrayBuffer())
			if (!buf.length) return null
			const contentType = (res.headers.get("content-type") ?? "image/png").split(";")[0]!.trim()
			const mime = contentType.startsWith("image/") ? contentType : "image/png"
			return `data:${mime};base64,${buf.toString("base64")}`
		} catch {
			return null
		}
	}

	private async fetchProjectGetJson(
		token: string,
		projectUuid: string,
		opts?: { bypassMissCooldown?: boolean }
	): Promise<unknown | null> {
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl || !projectUuid || token.startsWith("mock_dc_token_")) return null
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			this.log.warn(
				`DC project GET skipped: id is not a create-project slug …${projectUuid.slice(-12)} len=${projectUuid.length} (avoid /my/projects + /projects E_ROUTE_NOT_FOUND loops)`
			)
			return null
		}

		const missUntil = this.projectGetMissUntil.get(projectUuid) ?? 0
		if (!opts?.bypassMissCooldown && Date.now() < missUntil) {
			return null
		}
		// User-critical paths (mark-signed, fresh sync) must not stay blocked for 10 minutes
		// after a poll miss armed the cooldown.
		if (opts?.bypassMissCooldown) {
			this.projectGetMissUntil.delete(projectUuid)
		}

		for (const url of this.buildDoconchainProjectGetCandidateUrls(baseUrl, projectUuid)) {
			let res: Response
			try {
				res = await fetch(url, {
					headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
				})
			} catch {
				continue
			}
			if (!res.ok) continue
			try {
				const json = (await res.json()) as unknown
				this.projectGetMissUntil.delete(projectUuid)
				return json
			} catch {
				continue
			}
		}
		this.projectGetMissUntil.set(projectUuid, Date.now() + PROJECT_GET_MISS_COOLDOWN_MS)
		this.log.warn(
			`DC project GET miss for …${projectUuid.slice(-12)}; cooldown ${PROJECT_GET_MISS_COOLDOWN_MS / 1000}s (no remount/poll stampede)`
		)
		return null
	}

	/** Project GET: `Document Completed` / vault-completed types — not sign-only `file-reference-*-BXQ`. */
	async tryFetchSealedPdfUrlFromProjectGet(
		token: string,
		apiBaseUrl: string,
		projectUuid: string
	): Promise<string | undefined> {
		if (!projectUuid.trim() || shouldSkipDoconchainProjectHttp(projectUuid)) return undefined
		for (const url of this.buildDoconchainProjectGetCandidateUrls(apiBaseUrl, projectUuid)) {
			let res: Response
			try {
				res = await fetch(url, {
					headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
				})
			} catch {
				continue
			}
			if (!res.ok) continue
			let parsed: unknown
			try {
				parsed = (await res.json()) as unknown
			} catch {
				continue
			}
			const record = this.extractProjectGetRecord(parsed)
			if (!record) continue
			const hit = this.extractNotarizedPdfUrlFromProjectRecord(record)
			if (hit?.startsWith("http")) return hit
		}
		return undefined
	}

	/**
	 * Vault list is documented as `GET https://{host}/vault/items?...` (no `/api/v2` prefix on that path).
	 * If `DOCONCHAIN_API_URL` ends with `/api/v2`, strip it so we do not call `/api/v2/vault/items` by mistake.
	 */
	private doconchainVaultListHostRoot(apiUrl: string): string {
		let u = apiUrl.trim().replace(/\/+$/, "")
		if (/\/api\/v2$/i.test(u)) u = u.replace(/\/api\/v2$/i, "").replace(/\/+$/, "")
		return u.replace(/\/+$/, "")
	}

	/** Base URL that already includes `/api/v2` or gets it appended (matches {@link createProjectFromPdf} host rules). */
	private doconchainApiV2Prefix(apiUrl: string): string {
		const u = apiUrl.trim().replace(/\/+$/, "")
		if (/\/api\/v2$/i.test(u)) return u
		return `${u}/api/v2`
	}

	/**
	 * Enterprise “Get Specific Project” candidates — published as `GET /my/projects/{uuid}?user_type=ENTERPRISE_API`
	 * on `stg-api2.doconchain.com`, with `/api/v2/projects/...` as fallback. Host-root `GET /projects/{uuid}`
	 * does not exist on DocOnChain (E_ROUTE_NOT_FOUND).
	 */
	private buildDoconchainProjectGetCandidateUrls(
		apiBaseUrl: string,
		projectUuid: string
	): string[] {
		const apiPrefix = this.doconchainApiV2Prefix(apiBaseUrl)
		const listHost = this.doconchainVaultListHostRoot(apiBaseUrl)
		const enc = encodeURIComponent(projectUuid.trim())
		const qs = new URLSearchParams({ user_type: "ENTERPRISE_API" }).toString()
		return [`${listHost}/my/projects/${enc}?${qs}`, `${apiPrefix}/projects/${enc}?${qs}`]
	}

	private extractProjectGetRecord(parsed: unknown): Record<string, unknown> | null {
		const data = (parsed as { data?: unknown }).data
		if (data && typeof data === "object" && !Array.isArray(data)) {
			return data as Record<string, unknown>
		}
		if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
			return parsed as Record<string, unknown>
		}
		return null
	}

	/** DocOnChain DB `is_api_integration`: 1 = API plot workspace; 0 = platform UI (black sidebar). */
	readProjectApiIntegrationFlag(args: {
		token: string
		projectUuid: string
	}): Promise<boolean | null> {
		return this.readProjectApiIntegrationFlagInternal(args.token, args.projectUuid.trim())
	}

	private async readProjectApiIntegrationFlagInternal(
		token: string,
		projectUuid: string
	): Promise<boolean | null> {
		if (!projectUuid || token.startsWith("mock_dc_token_")) return null
		if (shouldSkipDoconchainProjectHttp(projectUuid)) {
			this.log.warn(
				`DC is_api_integration check skipped: id is not a create-project slug …${projectUuid.slice(-12)} len=${projectUuid.length}`
			)
			return null
		}
		const parsed = await this.fetchProjectGetJson(token, projectUuid)
		if (!parsed) return null
		const record = this.extractProjectGetRecord(parsed)
		if (!record) return null

		const candidates: Record<string, unknown>[] = [record]
		const nested = record.data
		if (nested && typeof nested === "object" && !Array.isArray(nested)) {
			candidates.push(nested as Record<string, unknown>)
		}

		for (const src of candidates) {
			for (const key of ["is_api_integration", "isApiIntegration", "api_integration"]) {
				const value = src[key]
				if (value === 1 || value === true || value === "1") return true
				if (value === 0 || value === false || value === "0") return false
			}
		}
		return null
	}

	private isDoconchainProjectRecordCompleted(record: Record<string, unknown>): boolean {
		const status = String(record.status ?? record.project_status ?? record.projectStatus ?? "")
			.trim()
			.toUpperCase()
			.replace(/\s+/g, "_")
		if (status === "COMPLETED" || status === "COMPLETE") return true
		if (record.completed_at || record.completedAt) return true
		return false
	}

	/**
	 * Published “Get Projects In Vault” query string: `user_type`, `per_page`, `page`, `user_items_only`, `api_integrated_projects_only`
	 * (string `yes` | `no`). Same shape as `GET https://stg-api2.doconchain.com/vault/items?...`.
	 */
	private buildVaultListQueryString(
		page: number,
		apiIntegratedProjectsOnly: "yes" | "no" = "no",
		projectUuid?: string
	): string {
		const qs = new URLSearchParams({
			user_type: "ENTERPRISE_API",
			per_page: String(VAULT_LIST_PER_PAGE),
			page: String(page),
			user_items_only: "no",
			api_integrated_projects_only: apiIntegratedProjectsOnly,
		})
		if (projectUuid?.trim()) qs.set("project_uuid", projectUuid.trim())
		return qs.toString()
	}

	/** `GET /api/v2/vault/items` — the only vault list route; `/vault/items/{uuid}` takes the list row `uuid`. */
	private doconchainVaultItemsUrl(apiBaseUrl: string): string {
		return `${this.doconchainApiV2Prefix(apiBaseUrl).replace(/\/$/, "")}/vault/items`
	}

	private vaultDetailResponseLooksNotFound(res: Response, errBody: string): boolean {
		if (res.status === 400 || res.status === 404) return true
		const t = errBody.toLowerCase()
		return t.includes("no item found") || t.includes("not found")
	}

	/**
	 * DocOnChain: `GET /vault/items` (paged) until we find a row that {@link vaultStoredIdMatchesVaultListRow matches} the stored id.
	 * Returns the list row **`uuid`** plus the **row** so {@link vaultDetailFetch} can add `category_id` / `client_id` query params (staging may 500 with `findOrganization` without that context).
	 */
	/** True when vault list has a completed row for this create-project id (proxy stream is likely to work). */
	async hasCompletedVaultListRowForProject(token: string, projectUuid: string): Promise<boolean> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || token.startsWith("mock_dc_token_")) return false
		const hit = await this.findVaultListRowForCreateProjectId(
			token,
			baseUrl,
			projectUuid.trim(),
			MEETING_VAULT_LIST_MAX_PAGES
		)
		return Boolean(hit && this.vaultItemStrictlyCompleted(hit.row))
	}

	/**
	 * `GET /vault/items/{uuid}?user_type=ENTERPRISE_API` — true when DocOnChain reports the project as completed in vault.
	 */
	async hasCompletedVaultDetailForProject(token: string, projectUuid: string): Promise<boolean> {
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl || !projectUuid.trim() || token.startsWith("mock_dc_token_")) return false
		try {
			const res = await this.vaultDetailFetch(token, baseUrl, projectUuid.trim())
			if (!res.ok) return false
			const body = await res.text()
			const data = this.parseVaultDetailData(body)
			return Boolean(data && this.vaultItemStrictlyCompleted(data))
		} catch {
			return false
		}
	}

	/**
	 * Meeting poll: DocOnChain has published the sealed notarized PDF (not a sign-only interim copy).
	 * True when project GET exposes sealed file types, or project/vault status is COMPLETED.
	 */
	async isSealedNotarizedPdfPublished(args: {
		token: string
		projectUuid: string
	}): Promise<boolean> {
		const projectUuid = args.projectUuid.trim()
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl || !projectUuid || args.token.startsWith("mock_dc_token_")) return false

		const sealedFromProject = await this.tryFetchSealedPdfUrlFromProjectGet(
			args.token,
			baseUrl,
			projectUuid
		)
		if (sealedFromProject?.startsWith("http")) return true

		const details = await this.getProjectDetails(args)
		if (details && isDoconchainProjectCompleted(details)) return true

		if (await this.hasCompletedVaultDetailForProject(args.token, projectUuid)) return true

		return this.hasCompletedVaultListRowForProject(args.token, projectUuid)
	}

	private sendNotarizedPdfBufferToResponse(
		res: ExpressResponse,
		buf: Buffer,
		opts?: { asAttachment?: boolean; cacheProjectUuid?: string }
	): boolean {
		if (this.isInterimSignOnlyNotarizedPdf(buf)) return false
		if (opts?.cacheProjectUuid?.trim()) {
			void writeNotarizedPdfBytesCache(opts.cacheProjectUuid, buf)
		}
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader(
			"Content-Disposition",
			opts?.asAttachment
				? 'attachment; filename="notarized-document.pdf"'
				: 'inline; filename="notarized-document.pdf"'
		)
		res.setHeader("Cache-Control", "private, max-age=86400")
		res.status(200).send(buf)
		return true
	}

	async trySendCachedNotarizedPdfToResponse(
		projectUuid: string,
		res: ExpressResponse,
		opts?: { asAttachment?: boolean }
	): Promise<boolean> {
		const cached = await readNotarizedPdfBytesCache(projectUuid)
		if (!cached?.length || cached.subarray(0, 4).toString("ascii") !== "%PDF") return false
		if (this.isInterimSignOnlyNotarizedPdf(cached)) {
			await deleteNotarizedPdfBytesCache(projectUuid)
			return false
		}
		const sent = this.sendNotarizedPdfBufferToResponse(res, cached, {
			asAttachment: opts?.asAttachment,
			cacheProjectUuid: projectUuid,
		})
		if (!sent) return false
		this.logDcVerbose(
			`[DocOnChain] notarized PDF bytes cache hit …${projectUuid.trim().slice(-12)}`
		)
		return true
	}

	streamPdfBufferToExpressResponse(
		res: ExpressResponse,
		buf: Buffer,
		opts?: { asAttachment?: boolean; filename?: string; documentPasswordForViewer?: string }
	): void {
		const filename = opts?.filename?.trim() || "document.pdf"
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader(
			"Content-Disposition",
			opts?.asAttachment ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`
		)
		res.setHeader("Cache-Control", "private, max-age=3600")
		const password = opts?.documentPasswordForViewer?.trim()
		if (password && !opts?.asAttachment) {
			res.setHeader("X-Qlegal-Document-Password", password)
		}
		res.status(200).send(buf)
	}

	private resolveDoconchainAbsoluteUrl(url: string): string | null {
		const trimmed = url.trim()
		if (!trimmed) return null
		if (/^https?:\/\//i.test(trimmed)) return trimmed
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl) return null
		try {
			return new URL(trimmed.startsWith("/") ? trimmed : `/${trimmed}`, baseUrl).href
		} catch {
			return null
		}
	}

	/** S3 presigned URLs break when Authorization is sent (returns 400 XML). */
	private isPresignedObjectStorageUrl(url: string): boolean {
		try {
			const u = new URL(url)
			if (/amazonaws\.com$/i.test(u.hostname) || u.hostname.endsWith(".amazonaws.com")) {
				return true
			}
			return u.searchParams.has("X-Amz-Signature") || u.searchParams.has("X-Amz-Algorithm")
		} catch {
			return /X-Amz-Signature=/i.test(url)
		}
	}

	/** Download PDF bytes from a DocOnChain HTTPS URL (project file, vault redirect, S3 presign). */
	async fetchHttpsPdfBytes(pdfUrl: string, token: string): Promise<Buffer | null> {
		return this.fetchPdfBytesFromUrl(pdfUrl, token)
	}

	private async fetchPdfBytesFromUrl(pdfUrl: string, token: string): Promise<Buffer | null> {
		const resolved = this.resolveDoconchainAbsoluteUrl(pdfUrl)
		if (!resolved) return null
		const presigned = this.isPresignedObjectStorageUrl(resolved)
		const headers: Record<string, string> = presigned
			? { Accept: "application/pdf, */*" }
			: {
					"Authorization": `Bearer ${token}`,
					"user-token": token,
					"Accept": "application/pdf, application/json, */*",
				}
		try {
			const pdfRes = await fetch(resolved, { headers, redirect: "follow" })
			if (!pdfRes.ok) return null
			const contentType = pdfRes.headers.get("content-type") ?? ""
			const buf = Buffer.from(await pdfRes.arrayBuffer())
			if (buf.length >= 5 && buf.subarray(0, 4).toString("ascii") === "%PDF") return buf
			if (contentType.includes("json") || buf[0] === 0x7b) {
				try {
					const json = JSON.parse(buf.toString("utf8")) as unknown
					const embedded = extractPdfBufferFromDoconchainPayload(json)
					if (embedded) return embedded
					const nestedUrl = extractHttpsUrlFromPassportPayload(json)
					if (nestedUrl && nestedUrl !== resolved) {
						return this.fetchPdfBytesFromUrl(nestedUrl, token)
					}
				} catch {
					/* ignore */
				}
			}
			return null
		} catch {
			return null
		}
	}

	async pipeHttpsPdfToExpressResponse(
		pdfUrl: string,
		token: string,
		res: ExpressResponse,
		opts?: { asAttachment?: boolean; cacheProjectUuid?: string; filename?: string }
	): Promise<boolean> {
		const buf = await this.fetchPdfBytesFromUrl(pdfUrl, token)
		if (!buf || this.isInterimSignOnlyNotarizedPdf(buf)) return false
		if (opts?.cacheProjectUuid?.trim()) {
			void writeNotarizedPdfBytesCache(opts.cacheProjectUuid, buf)
		}
		this.streamPdfBufferToExpressResponse(res, buf, {
			asAttachment: opts?.asAttachment,
			filename: opts?.filename,
		})
		return true
	}

	/** Public for meeting vault PDF proxy and registry flows. */
	async findVaultListRowForCreateProjectId(
		token: string,
		baseUrl: string,
		projectUuid: string,
		maxPagesOverride?: number
	): Promise<{ listRowUuid: string; row: Record<string, unknown> } | null> {
		const want = projectUuid.trim()
		if (!want) return null
		const cached = this.vaultListRowCache.get(want)
		if (cached && Date.now() < cached.until) return cached.hit

		const itemsUrl = this.doconchainVaultItemsUrl(baseUrl)
		const maxPages = Math.min(
			Math.max(
				1,
				typeof maxPagesOverride === "number"
					? maxPagesOverride
					: VAULT_LIST_PROJECT_UUID_LOOKUP_MAX_PAGES
			),
			VAULT_LIST_MAX_PAGES
		)
		// `project_uuid` filters server-side, so page 1 holds the row; an empty page means not vaulted yet.
		// Only keep paging when DC returned rows without honouring the filter.
		let filterIgnored = false
		{
			let listLastPageFromMeta: number | undefined
			for (let page = 1; page <= (filterIgnored ? maxPages : 1); page++) {
				const qs = this.buildVaultListQueryString(page, "no", want)
				const res = await fetch(`${itemsUrl}?${qs}`, {
					headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
				})
				if (!res.ok) break

				let json: { data?: Array<Record<string, unknown>>; meta?: { last_page?: number } }
				try {
					json = (await res.json()) as {
						data?: Array<Record<string, unknown>>
						meta?: { last_page?: number }
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`DC vault list (find row): invalid JSON page ${page} for …${want.slice(-12)} — ${msg.slice(0, 160)}`
					)
					break
				}
				if (
					listLastPageFromMeta === undefined &&
					typeof json.meta?.last_page === "number" &&
					json.meta.last_page >= 1
				) {
					listLastPageFromMeta = json.meta.last_page
				}
				const items = json.data ?? []
				for (const it of items) {
					const vu = this.vaultRowVaultItemUuid(it)
					if (vu && this.vaultStoredIdMatchesVaultListRow(want, it)) {
						const hit = { listRowUuid: vu.trim(), row: it }
						this.vaultListRowCache.set(want, { until: Date.now() + VAULT_LIST_ROW_CACHE_MS, hit })
						return hit
					}
				}
				if (page === 1 && items.length > 0) filterIgnored = true
				if (listLastPageFromMeta !== undefined && page >= listLastPageFromMeta) break
				if (items.length < VAULT_LIST_PER_PAGE) break
			}
		}
		return null
	}

	/**
	 * DocOnChain **Get Specific Project In Vault** query strings (see DC docs): official example is only
	 * `user_type=ENTERPRISE_API`. Some stacks need `category_id` / `client_id` from the list row — try **doc-first**
	 * minimal query, then extended, so we do not skip a 200 body with `url` / `files[].file_url` when extra params confuse the route.
	 */
	private buildVaultItemDetailQueryVariants(listRow?: Record<string, unknown>): string[] {
		const minimal = new URLSearchParams({ user_type: "ENTERPRISE_API" }).toString()
		if (!listRow) return [minimal]
		const p = new URLSearchParams({ user_type: "ENTERPRISE_API" })
		const cidRaw = listRow.category_id ?? listRow.categoryId
		const clidRaw = listRow.client_id ?? listRow.clientId
		if (cidRaw !== undefined && cidRaw !== null && String(cidRaw).trim() !== "") {
			p.set("category_id", String(cidRaw).trim())
		}
		if (clidRaw !== undefined && clidRaw !== null && String(clidRaw).trim() !== "") {
			p.set("client_id", String(clidRaw).trim())
		}
		const extended = p.toString()
		return extended === minimal ? [minimal] : [minimal, extended]
	}

	/**
	 * DocOnChain **Get Specific Project In Vault** (enterprise API):
	 * `GET https://{host}/vault/items/{uuid}?user_type=ENTERPRISE_API` — same path is tried first; then
	 * `GET {host}/api/v2/vault/items/{uuid}?…` if the host-root mount differs on a stack.
	 * Published docs describe `{uuid}` as the **project** id (`project_uuid`); **staging** sometimes needs the vault list row `uuid` from `GET /vault/items` (see {@link findVaultListRowForCreateProjectId}).
	 * **401 / 403:** caller should try another token / ENP email; this method tries every query + URL combination before returning the last response (minimal `user_type` may succeed where extended params returned 401 on some stacks).
	 * Uses {@link doconchainVaultListHostRoot} so `DOCONCHAIN_API_URL` may end with `/api/v2` without doubling the path.
	 */
	private async vaultDetailFetch(
		token: string,
		apiBaseUrl: string,
		projectOrFallbackUuid: string,
		listRow?: Record<string, unknown>
	): Promise<Response> {
		const given = projectOrFallbackUuid.trim()
		let vaultItemUuid = isDoconchainVaultItemUuidShape(given)
			? given
			: listRow
				? this.vaultRowVaultItemUuid(listRow)
				: undefined
		if (!vaultItemUuid) {
			const hit = await this.findVaultListRowForCreateProjectId(token, apiBaseUrl, given, 1)
			vaultItemUuid = hit?.listRowUuid
			listRow ??= hit?.row
		}
		if (!vaultItemUuid) {
			return new Response(JSON.stringify({ message: "No item found in vault" }), { status: 404 })
		}
		const base = `${this.doconchainVaultItemsUrl(apiBaseUrl)}/${encodeURIComponent(vaultItemUuid)}`
		const headers = {
			Authorization: `Bearer ${token}`,
			Accept: "application/json",
		} as const
		let last: Response | null = null
		for (const qs of this.buildVaultItemDetailQueryVariants(listRow)) {
			const res = await fetch(`${base}?${qs}`, { headers })
			last = res
			if (res.ok) return res
			if (res.status === 404 || res.status === 400) continue
			if (res.status >= 500 && res.status < 600) continue
			if (res.status === 401 || res.status === 403) continue
			return res
		}
		return last!
	}

	/**
	 * Some environments omit HTTPS URLs on vault list/detail JSON but expose a download route (redirect or JSON link).
	 */
	private absolutizeDcLocation(root: string, locRaw: string): string | undefined {
		const loc = locRaw.trim()
		if (/^https?:\/\//i.test(loc)) return loc
		if (loc.startsWith("//")) return `https:${loc}`
		if (loc.startsWith("/")) {
			const abs = `${root.replace(/\/$/, "")}${loc}`
			if (/^https?:\/\//i.test(abs)) return abs
		}
		return undefined
	}

	/**
	 * GET vault sealed PDF. Tries **host-root** `GET /vault/items/{slug}/…` (same tree as list/detail) and **`/api/v2/vault/items/…`**
	 * on stacks that only mount routes under the versioned prefix. Several path suffixes are probed because staging has returned
	 * `E_ROUTE_NOT_FOUND` for `/api/v2/vault/items/{id}/download` while other shapes exist on other stacks.
	 */
	private vaultDownloadCandidateUrls(
		apiBaseUrl: string,
		vaultSlug: string,
		vaultRow?: Record<string, unknown>
	): string[] {
		// DC binds `/vault/items/{uuid}/download` to the vault list row `uuid` only — never the project id or numeric id.
		if (!isDoconchainVaultItemUuidShape(vaultSlug.trim())) return []
		const itemUrl = `${this.doconchainVaultItemsUrl(apiBaseUrl)}/${encodeURIComponent(vaultSlug.trim())}/download`
		const urls: string[] = []
		const cidRaw = vaultRow?.category_id ?? vaultRow?.categoryId
		const clidRaw = vaultRow?.client_id ?? vaultRow?.clientId
		const cid =
			cidRaw !== undefined && cidRaw !== null && String(cidRaw).trim() !== "" ? String(cidRaw) : ""
		const clid =
			clidRaw !== undefined && clidRaw !== null && String(clidRaw).trim() !== ""
				? String(clidRaw)
				: ""

		const paramSets: Record<string, string>[] = [{ user_type: "ENTERPRISE_API" }]
		if (cid && clid)
			paramSets.push({ user_type: "ENTERPRISE_API", category_id: cid, client_id: clid })

		for (const params of paramSets) {
			const u = new URL(itemUrl)
			for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
			urls.push(u.toString())
		}
		return [...new Set(urls)]
	}

	private recordDownloadDiag(
		diag: DcDownloadProbeDiag | undefined,
		res: Response,
		method: string,
		url: string,
		raw: string
	): void {
		if (!diag) return
		const entry: DcDownloadProbeEntry = {
			status: res.status,
			method,
			url: url.length > 180 ? `…${url.slice(-140)}` : url,
			snippet: raw.replace(/\s+/g, " ").slice(0, 160),
		}
		diag.last = entry
		if (url.includes("/api/v2/")) diag.lastApiV2Mount = entry
		else diag.lastHostMount = entry
	}

	/**
	 * Single GET URL: manual redirect, JSON link extraction, then follow redirect (same behavior as vault download probes).
	 */
	private async tryGetSealedPdfFromSingleDownloadUrl(
		token: string,
		url: string,
		absolutizeRoot: string,
		diag?: DcDownloadProbeDiag
	): Promise<string | undefined> {
		const headers = {
			Authorization: `Bearer ${token}`,
			Accept: "application/json, application/pdf, */*",
		} as const
		try {
			const res = await fetch(url, { method: "GET", headers, redirect: "manual" })
			const locHdr = res.headers.get("location")
			const locTrim = locHdr?.trim()
			if (locTrim) {
				const absLoc = /^https?:\/\//i.test(locTrim)
					? locTrim
					: this.absolutizeDcLocation(absolutizeRoot, locHdr!)
				if (absLoc) return absLoc
			}
			const raw = await res.text().catch(() => "")
			if (!res.ok) {
				this.recordDownloadDiag(diag, res, "GET", url, raw)
				if (res.status === 404 || res.status === 400) return undefined
			} else {
				const fromJson = this.parseDownloadJsonBody(raw, absolutizeRoot)
				if (fromJson) return fromJson
			}
			try {
				const resFollow = await fetch(url, { method: "GET", headers, redirect: "follow" })
				const finalUrl = resFollow.url
				const rawFollow = await resFollow.text().catch(() => "")
				if (!resFollow.ok) this.recordDownloadDiag(diag, resFollow, "GET+follow", url, rawFollow)
				else {
					let leftOrigin = false
					try {
						leftOrigin = new URL(finalUrl).origin !== new URL(url).origin
					} catch {
						leftOrigin = false
					}
					if (leftOrigin && finalUrl.startsWith("http")) return finalUrl
					const fromJsonFollow = this.parseDownloadJsonBody(rawFollow, absolutizeRoot)
					if (fromJsonFollow) return fromJsonFollow
				}
			} catch {
				/* continue */
			}
		} catch {
			/* continue */
		}
		return undefined
	}

	/**
	 * Some staging stacks expose the sealed PDF at project scope (`GET …/api/v2/projects/{uuid}/download`) instead of vault item download.
	 */
	private async tryProjectSealedPdfFromDownloadEndpoints(
		token: string,
		apiBaseUrl: string,
		projectUuid: string,
		diag?: DcDownloadProbeDiag
	): Promise<string | undefined> {
		if (!projectUuid.trim() || shouldSkipDoconchainProjectHttp(projectUuid)) {
			if (shouldSkipDoconchainProjectHttp(projectUuid)) {
				this.log.warn(
					`DC projects/…/download skipped: id is not a create-project slug …${projectUuid.slice(-12)} len=${projectUuid.length}`
				)
			}
			return undefined
		}
		const apiPrefix = this.doconchainApiV2Prefix(apiBaseUrl)
		const listHost = this.doconchainVaultListHostRoot(apiBaseUrl)
		const enc = encodeURIComponent(projectUuid)
		const qs = new URLSearchParams({ user_type: "ENTERPRISE_API" }).toString()
		// Do not use `${listHost}/projects/.../download` or `/sealed/download` — staging returns E_ROUTE_NOT_FOUND.
		const candidates = [`${apiPrefix}/projects/${enc}/download?${qs}`]
		for (const url of candidates) {
			const hit = await this.tryGetSealedPdfFromSingleDownloadUrl(token, url, listHost, diag)
			if (hit?.startsWith("http") && this.isSealedNotarizedPdfUrl(hit)) return hit
		}
		return undefined
	}

	private parseDownloadJsonBody(raw: string, root: string): string | undefined {
		let j: unknown
		try {
			j = JSON.parse(raw) as unknown
		} catch {
			return undefined
		}
		const link = this.extractDoconchainLinkPayload(j)
		if (link) return link
		const d = (j as { data?: unknown }).data
		if (d && typeof d === "object") {
			const nested =
				this.extractVaultDocumentUrlDeep(d, 6, root) ??
				this.extractVaultDocumentUrl(d as Record<string, unknown>)
			if (nested?.startsWith("http")) return nested
		}
		return undefined
	}

	/**
	 * **GET only** on `{host}/vault/items/{slug}/download?user_type=ENTERPRISE_API` (+ optional category_id/client_id).
	 * Use `redirect: "manual"` then `redirect: "follow"` to capture `Location` / final URL (e.g. S3).
	 */
	private async tryVaultSealedPdfFromDownloadEndpoints(
		token: string,
		apiBaseUrl: string,
		itemSlugs: string[],
		vaultRow?: Record<string, unknown>,
		diag?: DcDownloadProbeDiag
	): Promise<string | undefined> {
		const listHost = this.doconchainVaultListHostRoot(apiBaseUrl)

		const slugs = [...new Set(itemSlugs.map(s => String(s).trim()).filter(Boolean))]
		for (const vaultSlug of slugs) {
			const candidates = this.vaultDownloadCandidateUrls(apiBaseUrl, vaultSlug, vaultRow)
			for (const url of candidates) {
				const hit = await this.tryGetSealedPdfFromSingleDownloadUrl(token, url, listHost, diag)
				if (hit?.startsWith("http") && this.isSealedNotarizedPdfUrl(hit)) return hit
			}
		}
		return undefined
	}

	private finalizeVaultRowForPdf(
		row: Record<string, unknown>,
		projectUuid: string,
		resolvedVia: string,
		apiRoot: string
	): DoconchainVaultPdfOutcome {
		if (!this.vaultItemStrictlyCompleted(row)) {
			const st = row.status !== undefined && row.status !== null ? String(row.status) : "null"
			return {
				outcome: "still_sealing",
				detail: `Vault status is not definitively completed (${st}). Sealing/notarization may still be processing — retry shortly.`,
			}
		}
		const url =
			this.extractNotarizedPdfUrlFromVaultRecord(row) ??
			this.extractVaultDocumentUrlDeep(row, 8, apiRoot) ??
			this.extractVaultDocumentUrl(row)
		const vaultCompleted = this.vaultItemStrictlyCompleted(row)
		const urlLooksInterim =
			Boolean(url) &&
			(this.isLikelyPreSealVaultPdfUrl(url!) || this.isLikelyInterimSignedWithoutNotarialSeal(url!))
		if (!url || (urlLooksInterim && !vaultCompleted)) {
			if (
				url &&
				(this.isLikelyPreSealVaultPdfUrl(url) || this.isLikelyInterimSignedWithoutNotarialSeal(url))
			) {
				this.log.debug(
					`DC vault ${resolvedVia}: row URL looks interim (${url.slice(0, 80)}…) — probing vault/project download for sealed PDF`
				)
			} else {
				this.logVaultMissingUrl(`DC vault ${resolvedVia}`, projectUuid, row, {
					dumpFullJson: resolvedVia === "detail",
				})
			}
			return {
				outcome: "ready_but_no_download_url",
				detail:
					url &&
					(this.isLikelyPreSealVaultPdfUrl(url) ||
						this.isLikelyInterimSignedWithoutNotarialSeal(url))
						? "Vault row only exposed a pre-seal or sign-only PDF URL — try vault download or wait for Document Completed."
						: "DocOnChain vault row appears completed but no HTTPS PDF URL was found — check staging field names (see server log keySample).",
				keySample: this.vaultPayloadKeySample(row),
			}
		}
		this.logResolvedNotarizedPdf(`vault_row_url_fields:${resolvedVia}`, projectUuid, url, row)
		return { outcome: "ok", signedPdfUrl: url, doconchainProjectUuid: projectUuid }
	}

	/**
	 * Full vault resolution for one **create-project** id: the same string stored as `doconchainProjectUuid` from `POST /api/v2/projects` (`data.uuid`).
	 * **DocOnChain pattern:** `GET /vault/items/{id}` is tried first with that id; when DC responds “not found” (400/404 / message), we page `GET /vault/items`, find the row where `project_uuid` matches (with short-ref prefix tolerance), then call **get specific** again with that row’s **`uuid`** plus **`category_id` / `client_id`** query params from the list row when present (may avoid staging `500 findOrganization`). The list row `uuid` is never persisted as `doconchainProjectUuid`.
	 */
	async resolveVaultNotarizedPdf(args: {
		token: string
		/** Create-project `data.uuid` / DB `doconchainProjectUuid` — not a plotted/signing-only id, not the vault list row `uuid`. */
		projectUuid: string
		/**
		 * Max `GET /vault/items` pages for this resolution (default {@link VAULT_LIST_MAX_PAGES}).
		 * Lower for latency-sensitive HTTP handlers (meeting signers) to reduce proxy timeouts while still probing recent vault rows.
		 */
		maxVaultListPages?: number
	}): Promise<DoconchainVaultPdfOutcome> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl || args.token.startsWith("mock_dc_token_")) {
			return { outcome: "vault_item_not_found", detail: "DocOnChain not configured or mock token" }
		}
		const root = baseUrl.replace(/\/$/, "")
		/** Host for vault HTTP only (strips trailing `/api/v2`). Use for resolving relative PDF paths — not the versioned project API base. */
		const vaultPublicRoot = this.doconchainVaultListHostRoot(baseUrl)
		const token = args.token
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid) {
			return { outcome: "vault_item_not_found", detail: "Missing DocOnChain project UUID" }
		}
		if (isDoconchainVaultItemUuidShape(projectUuid)) {
			this.log.warn(
				`DC resolveVaultNotarizedPdf: stored id looks like vault item UUID …${projectUuid.slice(-12)} — project APIs will be skipped; vault paths only`
			)
		}
		const listPageCap = Math.min(
			Math.max(1, args.maxVaultListPages ?? VAULT_LIST_MAX_PAGES),
			VAULT_LIST_MAX_PAGES
		)
		let detailHadProjectMismatch = false

		try {
			let res = await this.vaultDetailFetch(token, root, projectUuid)
			const firstDetailStatus = res.status
			let detailBody: string | null = null

			if (res.ok) {
				detailBody = await res.text()
			} else if (res.status === 401 || res.status === 403) {
				const t = await res.text().catch(() => "")
				this.logDcVerbose(
					`DC vault detail HTTP ${res.status} for create-project id …${projectUuid.slice(-12)} (${t.slice(0, 120)}) — continuing with vault list + download probes.`
				)
				// Same token can still list the row; retry Get Specific with **list folder context** on the project id (minimal vs extended query order is handled inside {@link vaultDetailFetch}).
				try {
					const hit401 = await this.findVaultListRowForCreateProjectId(
						token,
						baseUrl,
						projectUuid,
						listPageCap
					)
					if (hit401) {
						const res2 = await this.vaultDetailFetch(token, root, projectUuid, hit401.row)
						if (res2.ok) {
							detailBody = await res2.text()
						}
					}
				} catch {
					/* fall through to vault list scan */
				}
			} else {
				const errText = await res.text().catch(() => "")
				const notFoundish = this.vaultDetailResponseLooksNotFound(res, errText)
				if (notFoundish) {
					const listHit = await this.findVaultListRowForCreateProjectId(
						token,
						baseUrl,
						projectUuid,
						listPageCap
					)
					if (listHit) {
						this.logDcVerbose(
							`DC vault detail: create-project id not found; retrying with list row context …${listHit.listRowUuid.slice(-12)}`
						)
						res = await this.vaultDetailFetch(token, root, projectUuid, listHit.row)
						if (res.ok) {
							detailBody = await res.text()
						} else {
							const errWithCtx = await res.text().catch(() => "")
							const tryRowSegment =
								this.vaultDetailResponseLooksNotFound(res, errWithCtx) ||
								(res.status >= 500 && res.status < 600) ||
								res.status === 401 ||
								res.status === 403
							if (tryRowSegment) {
								res = await this.vaultDetailFetch(token, root, listHit.listRowUuid, listHit.row)
								if (res.ok) {
									detailBody = await res.text()
								} else {
									const t2 = await res.text().catch(() => "")
									const t2c = t2.replace(/\s+/g, " ")
									if (
										res.status >= 500 &&
										res.status < 600 &&
										t2c.toLowerCase().includes("findorganization")
									) {
										this.logDcVerbose(
											`DC vault detail (after list uuid): HTTP ${res.status} findOrganization — continuing. ${t2c.slice(0, 120)}`
										)
									} else if (
										res.status !== 400 &&
										res.status !== 404 &&
										res.status !== 401 &&
										res.status !== 403
									) {
										this.log.warn(
											`DC vault detail (after list uuid): HTTP ${res.status} ${t2c.slice(0, 180)}`
										)
									}
								}
							}
						}
					} else {
						this.logVaultDiagOnce(
							`vault-not-found:${projectUuid.slice(-12)}`,
							`DC vault detail: not found for create-project id …${projectUuid.slice(-12)} after ${listPageCap} list page(s).`,
							"warn"
						)
					}
				}
				if (
					!detailBody &&
					firstDetailStatus !== 401 &&
					firstDetailStatus !== 403 &&
					firstDetailStatus !== 400 &&
					firstDetailStatus !== 404
				) {
					this.log.warn(
						`DC vault detail ${projectUuid}: HTTP ${firstDetailStatus} ${errText.slice(0, 160)}`
					)
				}
			}

			if (detailBody) {
				const data = this.parseVaultDetailData(detailBody)
				if (data) {
					const rowPu = this.vaultRowProjectUuid(data)
					if (rowPu && !this.vaultIdsEquivalent(rowPu, projectUuid)) {
						detailHadProjectMismatch = true
						this.log.warn(
							`DC vault: stored id …${projectUuid.slice(-12)} resolves to different project_uuid=${rowPu.slice(0, 12)}… — using vault list`
						)
					} else {
						const finalized = this.finalizeVaultRowForPdf(
							data,
							projectUuid,
							"detail",
							vaultPublicRoot
						)
						if (finalized.outcome === "ok") return finalized
						if (finalized.outcome === "still_sealing") return finalized
						if (finalized.outcome === "ready_but_no_download_url") {
							const fromEnvelope = this.extractHttpsPdfFromVaultDetailJsonBody(
								detailBody,
								vaultPublicRoot
							)
							if (fromEnvelope?.startsWith("http") && this.isSealedNotarizedPdfUrl(fromEnvelope)) {
								this.logResolvedNotarizedPdf(
									"detail_json_envelope_https_scan",
									projectUuid,
									fromEnvelope,
									data
								)
								return {
									outcome: "ok",
									signedPdfUrl: fromEnvelope,
									doconchainProjectUuid: projectUuid,
								}
							}
							/** Prefer vault HTTP download before `GET …/projects/{uuid}` — project payloads often expose `file-reference-*` (signed) before notarial seal is on the vault object. */
							const slugs = this.buildVaultItemDownloadSlugs(projectUuid, data)
							const fromDl = await this.tryVaultSealedPdfFromDownloadEndpoints(
								token,
								baseUrl,
								slugs,
								data
							)
							if (fromDl?.startsWith("http") && this.isSealedNotarizedPdfUrl(fromDl)) {
								this.logResolvedNotarizedPdf(
									"detail_fallback_vault_item_download",
									projectUuid,
									fromDl,
									data
								)
								return {
									outcome: "ok",
									signedPdfUrl: fromDl,
									doconchainProjectUuid: projectUuid,
								}
							}
							const fromProjectGet = await this.tryFetchSealedPdfUrlFromProjectGet(
								token,
								baseUrl,
								projectUuid
							)
							if (fromProjectGet?.startsWith("http")) {
								this.logResolvedNotarizedPdf(
									"detail_fallback_project_get",
									projectUuid,
									fromProjectGet,
									data
								)
								return {
									outcome: "ok",
									signedPdfUrl: fromProjectGet,
									doconchainProjectUuid: projectUuid,
								}
							}
							const fromProject = await this.tryProjectSealedPdfFromDownloadEndpoints(
								token,
								baseUrl,
								projectUuid
							)
							if (fromProject?.startsWith("http")) {
								this.logResolvedNotarizedPdf(
									"detail_fallback_project_download_endpoints",
									projectUuid,
									fromProject,
									data
								)
								return {
									outcome: "ok",
									signedPdfUrl: fromProject,
									doconchainProjectUuid: projectUuid,
								}
							}
							/* list scan below often has numeric `id` + download route when detail JSON lacks a URL */
						}
					}
				}
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`DC vault detail failed ${projectUuid}: ${msg.slice(0, 200)}`)
		}

		type ListMatch = Record<string, unknown>
		let listUnauthorized: DoconchainVaultPdfOutcome | null = null
		const matches: ListMatch[] = []

		listScan: for (const apiIntegratedMode of ["no", "yes"] as const) {
			if (apiIntegratedMode === "yes" && matches.length > 0) break
			let listLastPageFromMeta: number | undefined
			for (let page = 1; page <= listPageCap; page++) {
				const qs = this.buildVaultListQueryString(page, apiIntegratedMode, projectUuid)
				const listCandidates = [`${this.doconchainVaultItemsUrl(baseUrl)}?${qs}`]
				let res: Response | null = null
				for (const listUrl of listCandidates) {
					const r = await fetch(listUrl, {
						headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
					})
					if (r.status === 401 || r.status === 403) {
						const t = await r.text().catch(() => "")
						listUnauthorized = {
							outcome: "unauthorized",
							httpStatus: r.status,
							detail: `DocOnChain vault list unauthorized (${r.status}). ${t.slice(0, 200)} — Bearer must be the same DC user that owns these vault rows (token mint email, DOCONCHAIN_API_TOKEN, org/sub-org).`,
						}
						res = r
						break
					}
					if (r.ok) {
						res = r
						break
					}
					res = r
				}
				if (listUnauthorized) break listScan
				if (!res?.ok) break

				let json: {
					data?: Array<Record<string, unknown>>
					meta?: { last_page?: number; per_page?: number; current_page?: number; total?: number }
				}
				try {
					json = (await res.json()) as {
						data?: Array<Record<string, unknown>>
						meta?: { last_page?: number; per_page?: number; current_page?: number; total?: number }
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`DC vault list: invalid JSON on page ${page} for project …${projectUuid.slice(-12)} — ${msg.slice(0, 160)}`
					)
					break
				}
				if (
					listLastPageFromMeta === undefined &&
					typeof json.meta?.last_page === "number" &&
					json.meta.last_page >= 1
				) {
					listLastPageFromMeta = json.meta.last_page
				}
				const items = json.data ?? []
				for (const item of items) {
					if (!this.vaultStoredIdMatchesVaultListRow(projectUuid, item)) continue
					matches.push(item)

					let rowForPdf = item
					const hasUrlDeep =
						Boolean(this.extractVaultDocumentUrlDeep(item, 8, vaultPublicRoot)) ||
						Boolean(this.extractVaultDocumentUrl(item))
					// Vault detail: Doc path param is **project_uuid**; merge list row folder context for every try (category_id/client_id were previously omitted for the primary project id).
					if (this.vaultItemStrictlyCompleted(item) && !hasUrlDeep) {
						const rowVaultUuid = this.vaultRowVaultItemUuid(item)
						const detailIdsOrdered: string[] = []
						const pushDetailId = (s: string | undefined) => {
							const t = s?.trim()
							if (t && !detailIdsOrdered.includes(t)) detailIdsOrdered.push(t)
						}
						pushDetailId(projectUuid)
						pushDetailId(this.vaultRowProjectUuid(item))
						pushDetailId(rowVaultUuid)
						for (const tryId of detailIdsOrdered) {
							try {
								const dres = await this.vaultDetailFetch(token, root, tryId, item)
								if (!dres.ok) continue
								const raw = await dres.text()
								const nested = this.parseVaultDetailData(raw)
								const fromEnvelope = this.extractHttpsPdfFromVaultDetailJsonBody(
									raw,
									vaultPublicRoot
								)
								if (!nested && !fromEnvelope) continue
								const merged = { ...item, ...(nested ?? {}) } as Record<string, unknown>
								if (fromEnvelope) {
									const has = Boolean(
										this.extractVaultDocumentUrl(merged) ||
										this.extractVaultDocumentUrlDeep(merged, 4, vaultPublicRoot)
									)
									if (!has) merged.url = fromEnvelope
								}
								rowForPdf = merged
								break
							} catch {
								/* try next id or keep list row */
							}
						}
					}

					const o = this.finalizeVaultRowForPdf(rowForPdf, projectUuid, "list", vaultPublicRoot)
					if (o.outcome === "ok") return o
					if (o.outcome === "still_sealing") continue
					if (o.outcome === "ready_but_no_download_url") {
						/** Same ordering as detail fallback: vault download tends to carry the sealed notarial PDF; project GET often returns `file-reference-*` (interim signed). */
						const slugs = this.buildVaultItemDownloadSlugs(projectUuid, rowForPdf)
						const fromDl = await this.tryVaultSealedPdfFromDownloadEndpoints(
							token,
							baseUrl,
							slugs,
							rowForPdf
						)
						if (fromDl?.startsWith("http") && this.isSealedNotarizedPdfUrl(fromDl)) {
							this.logResolvedNotarizedPdf(
								"list_row_fallback_vault_item_download",
								projectUuid,
								fromDl,
								rowForPdf
							)
							return {
								outcome: "ok",
								signedPdfUrl: fromDl,
								doconchainProjectUuid: projectUuid,
							}
						}
						this.log.warn(
							`DC vault download: no sealed PDF redirect for …${projectUuid.slice(-12)} (slugs=${slugs.length}) — will not use sign-only project GET`
						)
						const fromProjectGet = await this.tryFetchSealedPdfUrlFromProjectGet(
							token,
							baseUrl,
							projectUuid
						)
						if (fromProjectGet?.startsWith("http")) {
							this.logResolvedNotarizedPdf(
								"list_row_fallback_project_get",
								projectUuid,
								fromProjectGet,
								rowForPdf
							)
							return {
								outcome: "ok",
								signedPdfUrl: fromProjectGet,
								doconchainProjectUuid: projectUuid,
							}
						}
						const fromProjectDl = await this.tryProjectSealedPdfFromDownloadEndpoints(
							token,
							baseUrl,
							projectUuid
						)
						if (fromProjectDl?.startsWith("http")) {
							this.logResolvedNotarizedPdf(
								"list_row_fallback_project_download_endpoints",
								projectUuid,
								fromProjectDl,
								rowForPdf
							)
							return {
								outcome: "ok",
								signedPdfUrl: fromProjectDl,
								doconchainProjectUuid: projectUuid,
							}
						}
						continue
					}
				}
				if (listLastPageFromMeta !== undefined && page >= listLastPageFromMeta) break
				if (items.length < VAULT_LIST_PER_PAGE) break
			}
		}

		if (listUnauthorized) return listUnauthorized
		if (matches.length === 0) {
			const fromProjectNoList = await this.tryProjectSealedPdfFromDownloadEndpoints(
				token,
				baseUrl,
				projectUuid
			)
			if (fromProjectNoList?.startsWith("http")) {
				this.logResolvedNotarizedPdf(
					"no_list_match_project_download_endpoints",
					projectUuid,
					fromProjectNoList
				)
				return {
					outcome: "ok",
					signedPdfUrl: fromProjectNoList,
					doconchainProjectUuid: projectUuid,
				}
			}
			const fromProjectGetNoList = await this.tryFetchSealedPdfUrlFromProjectGet(
				token,
				baseUrl,
				projectUuid
			)
			if (fromProjectGetNoList?.startsWith("http")) {
				this.logResolvedNotarizedPdf("no_list_match_project_get", projectUuid, fromProjectGetNoList)
				return {
					outcome: "ok",
					signedPdfUrl: fromProjectGetNoList,
					doconchainProjectUuid: projectUuid,
				}
			}
			if (detailHadProjectMismatch) {
				return {
					outcome: "stored_uuid_mismatches_vault_project",
					detail:
						"Stored DocOnChain id does not match vault project_uuid for this row, and no vault list row matched the stored project UUID. Fix doconchainProjectUuid on this act.",
				}
			}
			return {
				outcome: "vault_item_not_found",
				detail:
					"No vault list row matched this project UUID yet (wrong id in DB vs DocOnChain, or vault not synced). Retry after completion.",
			}
		}
		const anyCompleted = matches.some(m => this.vaultItemStrictlyCompleted(m))
		if (!anyCompleted) {
			return {
				outcome: "still_sealing",
				detail:
					"This project appears in the vault list but nothing is marked completed yet — wait for sealing, then retry.",
			}
		}
		const primary = matches.find(m => this.vaultItemStrictlyCompleted(m)) ?? matches[0]!
		const vaultDlDiag: DcDownloadProbeDiag = {}
		const projectDlDiag: DcDownloadProbeDiag = {}
		const fromDownload = await this.tryVaultSealedPdfFromDownloadEndpoints(
			token,
			baseUrl,
			this.buildVaultItemDownloadSlugs(projectUuid, primary),
			primary,
			vaultDlDiag
		)
		if (fromDownload?.startsWith("http")) {
			this.logResolvedNotarizedPdf(
				"aggregate_vault_item_download",
				projectUuid,
				fromDownload,
				primary
			)
			return { outcome: "ok", signedPdfUrl: fromDownload, doconchainProjectUuid: projectUuid }
		}
		const fromProjectGetAgg = await this.tryFetchSealedPdfUrlFromProjectGet(
			token,
			baseUrl,
			projectUuid
		)
		if (fromProjectGetAgg?.startsWith("http")) {
			this.logResolvedNotarizedPdf("aggregate_project_get", projectUuid, fromProjectGetAgg, primary)
			return { outcome: "ok", signedPdfUrl: fromProjectGetAgg, doconchainProjectUuid: projectUuid }
		}
		const fromProjectAgg = await this.tryProjectSealedPdfFromDownloadEndpoints(
			token,
			baseUrl,
			projectUuid,
			projectDlDiag
		)
		if (fromProjectAgg?.startsWith("http")) {
			this.logResolvedNotarizedPdf(
				"aggregate_project_download_endpoints",
				projectUuid,
				fromProjectAgg,
				primary
			)
			return { outcome: "ok", signedPdfUrl: fromProjectAgg, doconchainProjectUuid: projectUuid }
		}
		this.logVaultRowJsonBlock("vault_list_aggregate_primary_row", projectUuid, primary)
		const probeSummary = [
			vaultDlDiag.lastApiV2Mount ?? vaultDlDiag.lastHostMount ?? vaultDlDiag.last,
			projectDlDiag.lastApiV2Mount ?? projectDlDiag.lastHostMount ?? projectDlDiag.last,
		]
			.filter((p): p is DcDownloadProbeEntry => Boolean(p))
			.map(p => `HTTP ${p.status} ${p.method} ${p.url}`)
			.join(" | ")
		this.logVaultDiagOnce(
			`vault-download-miss:${projectUuid.slice(-12)}`,
			`DocOnChain vault download probes missed for …${projectUuid.slice(-12)}${probeSummary ? ` (${probeSummary})` : ""}`,
			env.DOCONCHAIN_VERBOSE_LOGS === "true" ? "warn" : "debug"
		)
		return {
			outcome: "ready_but_no_download_url",
			detail:
				"Vault rows matched this project and look completed, but no HTTPS PDF URL was parsed. Inspect DC payload shapes in staging.",
			keySample: this.vaultPayloadKeySample(matches[0]!),
		}
	}

	/**
	 * Same as {@link fetchVaultItemForProject} but returns the full {@link DoconchainVaultPdfOutcome} for 401 handling / metrics.
	 */
	async fetchVaultItemForProjectWithOutcome(args: {
		token: string
		projectUuid: string
		maxVaultListPages?: number
	}): Promise<{
		result: { doconchainProjectUuid: string; signedPdfUrl?: string } | null
		outcome: DoconchainVaultPdfOutcome
	}> {
		const r = await this.resolveVaultNotarizedPdf(args)
		if (r.outcome === "ok") {
			return {
				result: { doconchainProjectUuid: r.doconchainProjectUuid, signedPdfUrl: r.signedPdfUrl },
				outcome: r,
			}
		}
		const tail =
			args.projectUuid.length <= 14 ? args.projectUuid : `…${args.projectUuid.slice(-14)}`
		if (r.outcome === "unauthorized") {
			this.log.warn(
				`fetchVaultItemForProject: DC unauthorized HTTP ${r.httpStatus} (${tail}) — vault list/detail token does not match DocOnChain user that owns this vault (check DOCONCHAIN_API_TOKEN vs project creator, ENP email used for generate/token, DOCONCHAIN_ORG_EMAIL / sub-org).`
			)
		} else if (r.outcome === "ready_but_no_download_url") {
			this.log.warn(
				`fetchVaultItemForProject: (${tail}) ${r.detail} keys=${r.keySample} — full vault row JSON was emitted above between DC_VAULT_ROW_JSON_BEGIN and DC_VAULT_ROW_JSON_END`
			)
		} else {
			const detail = "detail" in r ? r.detail : ""
			this.log.warn(
				`fetchVaultItemForProject: outcome=${r.outcome} (${tail}) ${detail.slice(0, 240)}`
			)
		}
		return { result: null, outcome: r }
	}

	private getMeetingNotarizedPdfCache(
		projectUuid: string
	): MeetingNotarizedPdfCacheEntry | undefined {
		const hit = this.meetingNotarizedPdfCache.get(projectUuid.trim())
		if (!hit) return undefined
		if (hit.expiresAt <= Date.now()) {
			this.meetingNotarizedPdfCache.delete(projectUuid.trim())
			return undefined
		}
		return hit
	}

	private setMeetingNotarizedPdfCache(
		projectUuid: string,
		url: string | null,
		opts?: { vaultAttempted?: boolean }
	) {
		const key = projectUuid.trim()
		const prev = this.meetingNotarizedPdfCache.get(key)
		const now = Date.now()
		this.meetingNotarizedPdfCache.set(key, {
			url,
			expiresAt: now + (url ? MEETING_NOTARIZED_PDF_CACHE_TTL_MS : 20_000),
			lastVaultAttemptAt: opts?.vaultAttempted ? now : (prev?.lastVaultAttemptAt ?? 0),
		})
	}

	/** Download sealed PDF bytes via vault `GET /vault/items/{slug}/download`. */
	private async tryDownloadVaultPdfBytes(args: {
		token: string
		baseUrl: string
		slug: string
		vaultRow?: Record<string, unknown>
	}): Promise<Buffer | null> {
		const listHost = this.doconchainVaultListHostRoot(args.baseUrl)
		const headers = {
			Authorization: `Bearer ${args.token}`,
			Accept: "application/pdf, application/json, */*",
		} as const
		const candidates = this.vaultDownloadCandidateUrls(args.baseUrl, args.slug, args.vaultRow)
		for (const url of candidates) {
			let dcRes: globalThis.Response
			try {
				dcRes = await fetch(url, { method: "GET", headers, redirect: "follow" })
			} catch {
				continue
			}
			if (!dcRes.ok) continue
			const buf = Buffer.from(await dcRes.arrayBuffer())
			if (buf.length >= 5 && buf.subarray(0, 4).toString("ascii") === "%PDF") {
				if (this.isVaultDownloadAcceptable(buf)) return buf
				continue
			}
			const fromJson = this.parseDownloadJsonBody(buf.toString("utf8"), listHost)
			if (!fromJson?.startsWith("http")) continue
			try {
				const s3 = await fetch(fromJson, { headers, redirect: "follow" })
				if (!s3.ok) continue
				const s3buf = Buffer.from(await s3.arrayBuffer())
				if (s3buf.subarray(0, 4).toString("ascii") === "%PDF") {
					if (this.isVaultDownloadAcceptable(s3buf)) return s3buf
				}
			} catch {
				continue
			}
		}
		return null
	}

	/**
	 * Stream sealed PDF via `GET /vault/items/{slug}/download` (legacy quanby path).
	 * `slug` is either the persisted create-project id (`doconchainProjectUuid`) or the vault list row `uuid` from {@link findVaultListRowForCreateProjectId} — never stored in DB.
	 */
	private async tryStreamVaultDownloadSlug(args: {
		token: string
		baseUrl: string
		projectUuid: string
		slug: string
		vaultRow?: Record<string, unknown>
		res: ExpressResponse
		disposition: string
	}): Promise<boolean> {
		const listHost = this.doconchainVaultListHostRoot(args.baseUrl)
		const headers = {
			Authorization: `Bearer ${args.token}`,
			Accept: "application/pdf, application/json, */*",
		} as const
		const candidates = this.vaultDownloadCandidateUrls(args.baseUrl, args.slug, args.vaultRow)
		for (const url of candidates) {
			let dcRes: globalThis.Response
			try {
				dcRes = await fetch(url, { method: "GET", headers, redirect: "follow" })
			} catch {
				continue
			}
			if (!dcRes.ok) continue
			const ct = (dcRes.headers.get("content-type") ?? "").toLowerCase()
			const buf = Buffer.from(await dcRes.arrayBuffer())
			if (buf.length < 5 || buf.subarray(0, 4).toString("ascii") !== "%PDF") {
				const fromJson = this.parseDownloadJsonBody(buf.toString("utf8"), listHost)
				if (fromJson?.startsWith("http")) {
					try {
						const s3buf = await this.fetchPdfBytesFromUrl(fromJson, args.token)
						if (!s3buf || s3buf.subarray(0, 4).toString("ascii") !== "%PDF") continue
						if (
							this.sendNotarizedPdfBufferToResponse(args.res, s3buf, {
								asAttachment: args.disposition.includes("attachment"),
								cacheProjectUuid: args.projectUuid,
							})
						) {
							return true
						}
						continue
					} catch {
						continue
					}
				}
				continue
			}
			if (
				!this.sendNotarizedPdfBufferToResponse(args.res, buf, {
					asAttachment: args.disposition.includes("attachment"),
					cacheProjectUuid: args.projectUuid,
				})
			) {
				continue
			}
			this.log.log(
				`[DocOnChain] vault download stream ok project=…${args.projectUuid.slice(-12)} slug=…${args.slug.slice(-12)} bytes=${buf.length}`
			)
			return true
		}
		return false
	}

	/**
	 * Meeting notarized PDF proxy: same vault resolution order as legacy `download-sealed-project.ts`.
	 * 1) `GET /vault/items/{doconchainProjectUuid}/download` when DC uses project id as vault path segment.
	 * 2) Page `GET /vault/items`, match `project_uuid` (or row `uuid` / `id`) to stored create-project id.
	 * 3) Retry download/detail with the list row's `uuid` (+ `category_id` / `client_id` from the row).
	 */
	async streamVaultNotarizedPdfToResponse(args: {
		token: string
		/** Create-project `data.uuid` from `POST /api/v2/projects` — DB `quicksign_projects.doconchainProjectUuid`. */
		projectUuid: string
		res: ExpressResponse
		asAttachment?: boolean
		/** User-initiated view/download: bypass vault list cooldown and scan more pages. */
		forceVaultScan?: boolean
	}): Promise<boolean> {
		const disposition = args.asAttachment
			? 'attachment; filename="notarized-document.pdf"'
			: 'inline; filename="notarized-document.pdf"'
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || args.token.startsWith("mock_dc_token_")) return false
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid) return false

		if (
			await this.trySendCachedNotarizedPdfToResponse(projectUuid, args.res, {
				asAttachment: args.asAttachment === true,
			})
		) {
			return true
		}

		const streamArgs = {
			token: args.token,
			baseUrl,
			projectUuid,
			res: args.res,
			disposition,
		}

		const isSealedPdfUrl = (u: string) => this.isSealedNotarizedPdfUrl(u)

		const meetingCache = this.getMeetingNotarizedPdfCache(projectUuid)
		const vaultOnCooldown =
			!args.forceVaultScan &&
			meetingCache?.lastVaultAttemptAt &&
			Date.now() - meetingCache.lastVaultAttemptAt < MEETING_VAULT_RETRY_COOLDOWN_MS

		const vaultListPages = args.forceVaultScan
			? Math.min(VAULT_LIST_MAX_PAGES, MEETING_VAULT_LIST_MAX_PAGES * 3)
			: MEETING_VAULT_LIST_MAX_PAGES

		// Step 1 — vault list row first (staging often binds download to list `uuid`, not create-project id).
		if (!vaultOnCooldown) {
			const hit = await this.findVaultListRowForCreateProjectId(
				args.token,
				baseUrl,
				projectUuid,
				vaultListPages
			)
			if (hit) {
				for (const slug of this.buildVaultItemDownloadSlugs(projectUuid, hit.row)) {
					if (await this.tryStreamVaultDownloadSlug({ ...streamArgs, slug, vaultRow: hit.row })) {
						return true
					}
				}
			}
		} else {
			this.logDcVerbose(
				`[DocOnChain] vault list scan skipped (cooldown) for …${projectUuid.slice(-12)}`
			)
		}

		// Step 2 — direct download using persisted create-project id.
		if (await this.tryStreamVaultDownloadSlug({ ...streamArgs, slug: projectUuid })) {
			return true
		}

		// Step 3 — project download/GET.
		const fromDl = await this.tryProjectSealedPdfFromDownloadEndpoints(
			args.token,
			baseUrl,
			projectUuid
		)
		if (fromDl?.startsWith("http") && isSealedPdfUrl(fromDl)) {
			const ok = await this.pipeHttpsPdfToExpressResponse(fromDl, args.token, args.res, {
				asAttachment: args.asAttachment === true,
				cacheProjectUuid: projectUuid,
			})
			if (ok) {
				this.setMeetingNotarizedPdfCache(projectUuid, fromDl)
				return true
			}
		}

		const sealedFromProject = await this.tryFetchSealedPdfUrlFromProjectGet(
			args.token,
			baseUrl,
			projectUuid
		)
		if (sealedFromProject?.startsWith("http") && isSealedPdfUrl(sealedFromProject)) {
			const ok = await this.pipeHttpsPdfToExpressResponse(sealedFromProject, args.token, args.res, {
				asAttachment: args.asAttachment === true,
				cacheProjectUuid: projectUuid,
			})
			if (ok) {
				this.setMeetingNotarizedPdfCache(projectUuid, sealedFromProject)
				this.log.log(
					`[DocOnChain] project GET Document Completed stream ok project=…${projectUuid.slice(-12)}`
				)
				return true
			}
		}

		if (!vaultOnCooldown) {
			this.setMeetingNotarizedPdfCache(projectUuid, null, { vaultAttempted: true })
		}

		return false
	}

	/** Reject DocOnChain sign-only PDFs that still lack the electronic notarial certification block. */
	private isInterimSignOnlyNotarizedPdf(buf: Buffer): boolean {
		if (pdfLooksLikeDoconchainCertificateOfCompletion(buf)) return true
		if (pdfHasBlankNotarialTemplateLines(buf)) return true
		if (pdfHasQlegalFooterWithoutDoconchainSeal(buf)) return true
		return looksLikePdfStrictlyMissingDoconchainNotarialSeal(buf)
	}

	/** Vault `GET …/items/{uuid}/download` — accept sealed export evidence (seal or /Encrypt). */
	private isVaultDownloadAcceptable(buf: Buffer, trustPublished = false): boolean {
		if (buf.length < 256) return false
		if (pdfLooksLikeDoconchainCertificateOfCompletion(buf)) return false
		if (pdfHasBlankNotarialTemplateLines(buf)) return false
		if (pdfHasQlegalFooterWithoutDoconchainSeal(buf)) return false
		if (pdfHasDoconchainSealedExportEvidence(buf)) return true
		// Completed projects: seal text may live in compressed streams we cannot scan.
		return trustPublished && isAcceptableSealedNotarizedPdf(buf, true)
	}

	/** When the source URL is a sign-only file, require seal text or password encryption — never page count. */
	private isDownloadedNotarizedPdfAcceptable(
		buf: Buffer,
		sourceUrl: string,
		trustPublished = false
	): boolean {
		if (this.isInterimSignOnlyNotarizedPdf(buf)) return false
		if (pdfHasDoconchainSealedExportEvidence(buf)) return true
		if (trustPublished) return isAcceptableSealedNotarizedPdf(buf, true)
		if (!this.isLikelyInterimSignedWithoutNotarialSeal(sourceUrl)) {
			return false
		}
		return pdfHasDoconchainNotarialSeal(buf) || pdfBufferLooksEncrypted(buf)
	}

	/** Download sealed notarized PDF bytes (cache → project fast URL → optional vault in fast path). */
	async fetchNotarizedPdfBytes(args: {
		token: string
		projectUuid: string
		/** When true, run a vault scan if the fast project path has no sealed PDF yet. */
		tryVault?: boolean
		/** When true, bypass URL/bytes cache and scan vault more aggressively (user-initiated view). */
		forceVaultScan?: boolean
		/**
		 * When true (QuickSign `completed`), accept published PDFs whose seal text is not
		 * readable in a latin1 scan (compressed streams) — used by notarial-book View.
		 */
		trustPublished?: boolean
	}): Promise<Buffer | null> {
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid || args.token.startsWith("mock_dc_token_")) return null
		const trustPublished = args.trustPublished === true

		if (!args.forceVaultScan) {
			const cached = await readNotarizedPdfBytesCache(projectUuid)
			if (cached?.length && cached.subarray(0, 4).toString("ascii") === "%PDF") {
				if (!this.isInterimSignOnlyNotarizedPdf(cached)) return cached
				await deleteNotarizedPdfBytesCache(projectUuid)
			}
		}

		const isSealedPdfUrl = (u: string) =>
			!this.isLikelyPreSealVaultPdfUrl(u) && !this.isLikelyInterimSignedWithoutNotarialSeal(u)

		const downloadValidated = async (url: string): Promise<Buffer | null> => {
			try {
				const buf = await this.fetchPdfBytesFromUrl(url, args.token)
				if (!buf || buf.length < 5 || buf.subarray(0, 4).toString("ascii") !== "%PDF") return null
				if (!this.isDownloadedNotarizedPdfAcceptable(buf, url, trustPublished)) {
					return null
				}
				await writeNotarizedPdfBytesCache(projectUuid, buf)
				return buf
			} catch {
				return null
			}
		}

		const vaultListPages = args.forceVaultScan
			? Math.min(VAULT_LIST_MAX_PAGES, MEETING_VAULT_LIST_MAX_PAGES * 3)
			: MEETING_VAULT_LIST_MAX_PAGES

		const tryVaultDownloadBytes = async (): Promise<Buffer | null> => {
			const baseUrl = env.DOCONCHAIN_API_URL
			if (!baseUrl?.trim()) return null
			const hit = await this.findVaultListRowForCreateProjectId(
				args.token,
				baseUrl,
				projectUuid,
				vaultListPages
			)
			const slugs = hit ? this.buildVaultItemDownloadSlugs(projectUuid, hit.row) : [projectUuid]
			for (const slug of slugs) {
				const buf = await this.tryDownloadVaultPdfBytes({
					token: args.token,
					baseUrl,
					slug,
					vaultRow: hit?.row,
				})
				if (!buf) continue
				if (buf.length < 5 || buf.subarray(0, 4).toString("ascii") !== "%PDF") continue
				if (!this.isVaultDownloadAcceptable(buf, trustPublished)) continue
				await writeNotarizedPdfBytesCache(projectUuid, buf)
				return buf
			}
			return null
		}

		if (args.tryVault || args.forceVaultScan) {
			const fromVault = await tryVaultDownloadBytes()
			if (fromVault) return fromVault
		}

		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (baseUrl) {
			const fromProjectDl = await this.tryProjectSealedPdfFromDownloadEndpoints(
				args.token,
				baseUrl,
				projectUuid
			)
			if (fromProjectDl?.startsWith("http")) {
				const buf = await downloadValidated(fromProjectDl)
				if (buf) return buf
			}

			const fromProjectGet = await this.tryFetchSealedPdfUrlFromProjectGet(
				args.token,
				baseUrl,
				projectUuid
			)
			if (fromProjectGet?.startsWith("http")) {
				const buf = await downloadValidated(fromProjectGet)
				if (buf) return buf
			}
		}

		let url = await this.fetchSignedPdfUrlFromProjectFast(args)
		if (!url?.startsWith("http") && args.tryVault) {
			const vault = await this.resolveVaultNotarizedPdf({
				token: args.token,
				projectUuid,
				maxVaultListPages: vaultListPages,
			})
			if (
				vault.outcome === "ok" &&
				vault.signedPdfUrl?.startsWith("http") &&
				isSealedPdfUrl(vault.signedPdfUrl)
			) {
				url = vault.signedPdfUrl
				this.setMeetingNotarizedPdfCache(projectUuid, url)
			}
		}
		if (url?.startsWith("http")) {
			const buf = await downloadValidated(url)
			if (buf) return buf
		}

		if (!args.tryVault && !args.forceVaultScan) {
			const fromVault = await tryVaultDownloadBytes()
			if (fromVault) return fromVault
		}

		return null
	}

	/**
	 * In-meeting notarized PDF: cache → quick project download/GET (`Document Completed`) → throttled vault scan.
	 * Vault list paging is expensive; do not run it on every meeting poll or page refresh.
	 */
	async fetchSignedPdfUrlFromProjectFast(args: {
		token: string
		projectUuid: string
	}): Promise<string | undefined> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || args.token.startsWith("mock_dc_token_")) return undefined
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid) return undefined

		const cached = this.getMeetingNotarizedPdfCache(projectUuid)
		if (cached?.url) {
			this.logDcVerbose(`[DocOnChain] meeting notarized PDF cache hit …${projectUuid.slice(-12)}`)
			return cached.url
		}

		const isSealedPdfUrl = (u: string) =>
			!this.isLikelyPreSealVaultPdfUrl(u) && !this.isLikelyInterimSignedWithoutNotarialSeal(u)

		const fromDl = await this.tryProjectSealedPdfFromDownloadEndpoints(
			args.token,
			baseUrl,
			projectUuid
		)
		if (fromDl?.startsWith("http") && isSealedPdfUrl(fromDl)) {
			this.logResolvedNotarizedPdf("meeting_fast_project_download", projectUuid, fromDl)
			this.setMeetingNotarizedPdfCache(projectUuid, fromDl)
			return fromDl
		}

		const fromGet = await this.tryFetchSealedPdfUrlFromProjectGet(args.token, baseUrl, projectUuid)
		if (fromGet?.startsWith("http") && this.isSealedNotarizedPdfUrl(fromGet)) {
			this.logResolvedNotarizedPdf("meeting_fast_project_get", projectUuid, fromGet)
			this.setMeetingNotarizedPdfCache(projectUuid, fromGet)
			return fromGet
		}

		const now = Date.now()
		const vaultCooldown =
			cached?.lastVaultAttemptAt &&
			now - cached.lastVaultAttemptAt < MEETING_VAULT_RETRY_COOLDOWN_MS
		if (vaultCooldown) {
			return undefined
		}

		this.setMeetingNotarizedPdfCache(projectUuid, null, { vaultAttempted: true })
		const vault = await this.resolveVaultNotarizedPdf({
			token: args.token,
			projectUuid,
			maxVaultListPages: MEETING_VAULT_LIST_MAX_PAGES,
		})
		if (
			vault.outcome === "ok" &&
			vault.signedPdfUrl?.startsWith("http") &&
			isSealedPdfUrl(vault.signedPdfUrl)
		) {
			this.setMeetingNotarizedPdfCache(projectUuid, vault.signedPdfUrl)
			return vault.signedPdfUrl
		}

		this.logVaultDiagOnce(
			`meeting-sealed-not-ready:${projectUuid.slice(-12)}`,
			`[DocOnChain] meeting sealed PDF not ready for …${projectUuid.slice(-12)} (vault=${vault.outcome})`,
			"warn"
		)
		return undefined
	}

	/**
	 * Silent path for meetings: discards typed outcomes (see {@link resolveVaultNotarizedPdf}).
	 */
	async fetchVaultItemForProject(args: {
		token: string
		projectUuid: string
		maxVaultListPages?: number
	}): Promise<{ doconchainProjectUuid: string; signedPdfUrl?: string } | null> {
		const { result } = await this.fetchVaultItemForProjectWithOutcome(args)
		return result
	}

	/**
	 * Vault document code for DOC Verify (`code` on sealed PDF / DOC Vault).
	 * Uses the same vault detail + list scan as notarized PDF resolution, without downloading the PDF.
	 */
	async fetchVaultDocumentCode(args: {
		token: string
		projectUuid: string
		maxVaultListPages?: number
	}): Promise<string | null> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || args.token.startsWith("mock_dc_token_")) return null

		const root = baseUrl.replace(/\/$/, "")
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid) return null

		const readCodeFromDetailBody = (bodyText: string | null): string | null => {
			if (!bodyText) return null
			const data = this.parseVaultDetailData(bodyText)
			return data ? extractDoconchainDocumentCode(data) : null
		}

		let res = await this.vaultDetailFetch(args.token, root, projectUuid)
		if (res.ok) {
			const code = readCodeFromDetailBody(await res.text())
			if (code) return code
		}

		const listPageCap = Math.min(Math.max(1, args.maxVaultListPages ?? 5), VAULT_LIST_MAX_PAGES)
		const listHit = await this.findVaultListRowForCreateProjectId(
			args.token,
			baseUrl,
			projectUuid,
			listPageCap
		)
		if (!listHit) return null

		const fromList = extractDoconchainDocumentCode(listHit.row)
		if (fromList) return fromList

		res = await this.vaultDetailFetch(args.token, root, listHit.listRowUuid, listHit.row)
		if (res.ok) {
			return readCodeFromDetailBody(await res.text())
		}
		return null
	}

	/**
	 * DocOnChain DOC Verify — `POST /api/v2/verifications/document/verify?user_type=ENTERPRISE_API`.
	 * Confirms a notarized PDF or vault document code is authentic and untampered.
	 */
	async verifyDocumentAuthenticity(args: {
		token: string
		userUuid: string
		code?: string
		pdf?: Buffer
		filename?: string
		allowMock?: boolean
	}): Promise<{
		ok: boolean
		status: string
		message: string
		documentCode: string | null
		projectUuid: string | null
		verificationUuid: string | null
		verifiedAt: string | null
		httpStatus: number
	}> {
		const code = args.code?.trim()
		const hasFile = Boolean(args.pdf && args.pdf.length > 0)
		if (!code && !hasFile) {
			return {
				ok: false,
				status: "invalid_request",
				message: "Provide a document code or upload a PDF to verify.",
				documentCode: null,
				projectUuid: null,
				verificationUuid: null,
				verifiedAt: null,
				httpStatus: 400,
			}
		}

		const userUuid = args.userUuid.trim()
		if (!userUuid) {
			return {
				ok: false,
				status: "invalid_request",
				message: "DocOnChain user context is not configured for verification.",
				documentCode: code ?? null,
				projectUuid: null,
				verificationUuid: null,
				verifiedAt: null,
				httpStatus: 400,
			}
		}

		const allowMock = args.allowMock ?? true
		if (allowMock && (!this.isConfigured() || args.token.startsWith("mock_dc_token_"))) {
			const mockOk = Boolean(code || hasFile)
			return {
				ok: mockOk,
				status: mockOk ? "verified" : "failed",
				message: mockOk
					? "Document verified (local mock — DocOnChain not configured)."
					: "Document could not be verified (mock).",
				documentCode: code ?? "MOCK-VERIFY",
				projectUuid: mockOk ? "mock-project-uuid" : null,
				verificationUuid: null,
				verifiedAt: mockOk ? new Date().toISOString() : null,
				httpStatus: mockOk ? 200 : 422,
			}
		}

		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim()) {
			return {
				ok: false,
				status: "unavailable",
				message: "Document verification is not configured.",
				documentCode: code ?? null,
				projectUuid: null,
				verificationUuid: null,
				verifiedAt: null,
				httpStatus: 503,
			}
		}

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const boundary = `QLDCV${randomUUID().replace(/-/g, "")}`
		const fields: Record<string, string> = { user_uuid: userUuid }
		if (code) fields.code = code
		const files =
			hasFile && args.pdf
				? {
						file: {
							filename: args.filename?.trim() || "document.pdf",
							contentType: "application/pdf",
							data: args.pdf,
						},
					}
				: undefined
		const body = buildDoconchainMultipartBody(boundary, fields, files)
		const url = `${apiV2}/verifications/document/verify?user_type=ENTERPRISE_API`

		let res: Response
		try {
			res = await fetch(url, {
				method: "POST",
				headers: {
					"Authorization": `Bearer ${args.token}`,
					"Content-Type": `multipart/form-data; boundary=${boundary}`,
					"Accept": "application/json",
				},
				body,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`DC document verify network error: ${msg.slice(0, 200)}`)
			return {
				ok: false,
				status: "unavailable",
				message: "Could not reach DocOnChain verification service. Try again shortly.",
				documentCode: code ?? null,
				projectUuid: null,
				verificationUuid: null,
				verifiedAt: null,
				httpStatus: 503,
			}
		}

		const raw = await res.text()
		let json: Record<string, unknown> = {}
		try {
			json = JSON.parse(raw) as Record<string, unknown>
		} catch {
			json = {}
		}

		const envelope = parseDoconchainVerifyEnvelope(json)
		const doc =
			json.document && typeof json.document === "object"
				? (json.document as Record<string, unknown>)
				: envelope.data
		const documentCode =
			(typeof doc?.code === "string" && doc.code) ||
			(typeof envelope.data?.code === "string" && envelope.data.code) ||
			(typeof json.code === "string" && json.code) ||
			code ||
			null
		const verifiedAt =
			(typeof doc?.verified_at === "string" && doc.verified_at) ||
			(typeof envelope.data?.verified_at === "string" && envelope.data.verified_at) ||
			(typeof json.verified_at === "string" && json.verified_at) ||
			null
		const apiStatus = envelope.status
		const apiMessage =
			envelope.message || (typeof json.error === "string" && json.error) || raw.slice(0, 240)
		const projectUuid =
			(typeof envelope.data?.project_uuid === "string" && envelope.data.project_uuid.trim()) ||
			(typeof envelope.data?.projectUuid === "string" && envelope.data.projectUuid.trim()) ||
			(typeof doc?.project_uuid === "string" && doc.project_uuid.trim()) ||
			(typeof doc?.projectUuid === "string" && doc.projectUuid.trim()) ||
			null
		const verificationUuid =
			(typeof envelope.data?.verification_uuid === "string" &&
				envelope.data.verification_uuid.trim()) ||
			(typeof envelope.data?.verificationUuid === "string" &&
				envelope.data.verificationUuid.trim()) ||
			(typeof doc?.verification_uuid === "string" && doc.verification_uuid.trim()) ||
			null

		if (res.ok && isDoconchainVerifySuccessStatus(apiStatus)) {
			const friendlyMessage =
				apiMessage && apiMessage.toLowerCase() !== "ok"
					? apiMessage
					: "Document successfully verified with DocOnChain."
			this.logDcVerbose(
				`DC document verify OK status=${apiStatus} project=${String(projectUuid ?? "").slice(0, 12)}`
			)
			return {
				ok: true,
				status: apiStatus || "verified",
				message: friendlyMessage,
				documentCode,
				projectUuid,
				verificationUuid,
				verifiedAt,
				httpStatus: res.status,
			}
		}

		if (res.status === 404) {
			return {
				ok: false,
				status: "not_found",
				message: apiMessage || "Document not found in DocOnChain.",
				documentCode,
				projectUuid,
				verificationUuid,
				verifiedAt: null,
				httpStatus: 404,
			}
		}

		if (res.status === 422) {
			return {
				ok: false,
				status: "not_verified",
				message: apiMessage || "Document could not be verified (may be altered or unknown).",
				documentCode,
				projectUuid,
				verificationUuid,
				verifiedAt: null,
				httpStatus: 422,
			}
		}

		if (res.status === 401 || res.status === 403) {
			return {
				ok: false,
				status: "unauthorized",
				message: "Verification service rejected the request. Check DocOnChain credentials.",
				documentCode,
				projectUuid,
				verificationUuid,
				verifiedAt: null,
				httpStatus: res.status,
			}
		}

		this.log.warn(
			`DC document verify failed HTTP ${res.status} status=${apiStatus || "—"}: ${raw.slice(0, 280)}`
		)
		return {
			ok: false,
			status: apiStatus || "error",
			message:
				apiStatus && !isDoconchainVerifySuccessStatus(apiStatus)
					? `DocOnChain verification status: ${apiStatus}`
					: apiMessage || `DocOnChain verification failed (${res.status}).`,
			documentCode,
			projectUuid,
			verificationUuid,
			verifiedAt: null,
			httpStatus: res.status >= 400 ? res.status : 502,
		}
	}

	private emptyVerificationDetails(verificationUuid: string | null): DoconchainVerificationDetails {
		return {
			verificationUuid,
			projectUuid: null,
			status: null,
			documentName: null,
			verificationDate: null,
			projectName: null,
			projectReferenceNumber: null,
			signers: [],
		}
	}

	/**
	 * `GET /api/v2/verifications/:uuid` — Show Verification (project uuid + audit metadata).
	 */
	async fetchDoconchainVerificationDetails(args: {
		token: string
		verificationUuid: string
	}): Promise<DoconchainVerificationDetails> {
		const verificationUuid = args.verificationUuid.trim()
		if (!verificationUuid) return this.emptyVerificationDetails(null)

		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl) return this.emptyVerificationDetails(verificationUuid)

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const url = `${apiV2}/verifications/${encodeURIComponent(verificationUuid)}?user_type=ENTERPRISE_API`
		const authHeaders = {
			"Authorization": `Bearer ${args.token}`,
			"user-token": args.token,
			"Accept": "application/json",
		} as const

		let res: Response
		try {
			res = await fetch(url, { headers: authHeaders })
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`DC show verification network error: ${msg.slice(0, 160)}`)
			return this.emptyVerificationDetails(verificationUuid)
		}

		if (!res.ok) {
			this.log.warn(`DC show verification HTTP ${res.status} uuid=${verificationUuid.slice(0, 12)}`)
			return this.emptyVerificationDetails(verificationUuid)
		}

		let json: unknown
		try {
			json = await res.json()
		} catch {
			return this.emptyVerificationDetails(verificationUuid)
		}

		const parsed = parseDoconchainVerificationDetails(json)
		this.logDcVerbose(
			`DC show verification project=${String(parsed.projectUuid ?? "").slice(0, 12)} signers=${parsed.signers.length}`
		)
		return {
			...parsed,
			verificationUuid: parsed.verificationUuid ?? verificationUuid,
		}
	}

	private async fetchPassportViewPdfBytes(args: {
		token: string
		projectUuid: string
		view: string
	}): Promise<Buffer | null> {
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl) return null
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid || shouldSkipDoconchainProjectHttp(projectUuid)) return null
		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const url = `${apiV2}/projects/${encodeURIComponent(projectUuid)}/passport?user_type=ENTERPRISE_API&view=${encodeURIComponent(args.view)}`
		let res: Response
		try {
			res = await fetch(url, {
				headers: {
					"Authorization": `Bearer ${args.token}`,
					"user-token": args.token,
					"Accept": "application/pdf, application/json, */*",
				},
			})
		} catch {
			return null
		}
		if (!res.ok) return null

		const contentType = res.headers.get("content-type") ?? ""
		const buf = Buffer.from(await res.arrayBuffer())
		if (buf.length >= 5 && buf.subarray(0, 4).toString("ascii") === "%PDF") return buf

		const text = buf.toString("utf8").trim()
		if (text.startsWith("http") || text.startsWith("/")) {
			const pdf = await this.fetchPdfBytesFromUrl(text, args.token)
			if (pdf) return pdf
		}

		if (!contentType.includes("json") && buf[0] !== 0x7b) return null

		try {
			const json = JSON.parse(text) as unknown
			const embedded = extractPdfBufferFromDoconchainPayload(json)
			if (embedded) return embedded
			const httpsUrl = extractHttpsUrlFromPassportPayload(json)
			if (httpsUrl) return this.fetchPdfBytesFromUrl(httpsUrl, args.token)
			const stringUrl =
				json &&
				typeof json === "object" &&
				!Array.isArray(json) &&
				typeof (json as Record<string, unknown>).data === "string"
					? String((json as Record<string, unknown>).data)
					: null
			if (stringUrl) {
				const pdf = await this.fetchPdfBytesFromUrl(stringUrl, args.token)
				if (pdf) return pdf
			}
		} catch {
			/* ignore */
		}
		return null
	}

	/**
	 * Certificate PDF: Show Verification → project uuid → passport `certificate_url` → S3 PDF.
	 */
	async fetchCertificateOfCompletionPdf(args: {
		token: string
		projectUuid?: string | null
		verificationUuid?: string | null
		certificateUrl?: string | null
	}): Promise<Buffer | null> {
		let projectUuid = args.projectUuid?.trim() || null
		let certificateUrl = args.certificateUrl?.trim() || null
		const verificationUuid = args.verificationUuid?.trim() || null

		if (verificationUuid && !projectUuid) {
			const details = await this.fetchDoconchainVerificationDetails({
				token: args.token,
				verificationUuid,
			})
			projectUuid = details.projectUuid?.trim() || null
		}

		if (!certificateUrl && projectUuid) {
			const passport = await this.fetchProjectPassportCertificateUrl({
				token: args.token,
				projectUuid,
			})
			certificateUrl = passport.certificateUrl
		}

		if (!certificateUrl) return null
		return this.fetchPdfBytesFromUrl(certificateUrl, args.token)
	}

	async fetchCertificateOfCompletionPdfBytes(args: {
		token: string
		projectUuid: string | null
		verificationUuid: string | null
		certificateUrl: string | null
	}): Promise<Buffer | null> {
		return this.fetchCertificateOfCompletionPdf(args)
	}

	async streamCertificateOfCompletionToResponse(
		res: ExpressResponse,
		args: {
			token: string
			projectUuid?: string | null
			verificationUuid?: string | null
			certificateUrl?: string | null
			asAttachment?: boolean
		}
	): Promise<boolean> {
		const buf = await this.fetchCertificateOfCompletionPdf(args)
		if (!buf) return false
		this.streamPdfBufferToExpressResponse(res, buf, {
			asAttachment: args.asAttachment,
			filename: "certificate-of-completion.pdf",
		})
		return true
	}

	/**
	 * `GET /api/v2/projects/:uuid/passport` — Certificate of Completion (view=certificate_url).
	 */
	async fetchProjectPassportCertificateUrl(args: {
		token: string
		projectUuid: string
	}): Promise<{ certificateUrl: string | null; view: string | null }> {
		const projectUuid = args.projectUuid.trim()
		if (!projectUuid || shouldSkipDoconchainProjectHttp(projectUuid)) {
			return { certificateUrl: null, view: null }
		}

		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl) return { certificateUrl: null, view: null }

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const views = ["certificate_url", "verifiable_presentation", "history", "blockchain"] as const

		for (const view of views) {
			const url = `${apiV2}/projects/${encodeURIComponent(projectUuid)}/passport?user_type=ENTERPRISE_API&view=${encodeURIComponent(view)}`
			let res: Response
			try {
				res = await fetch(url, {
					headers: {
						Authorization: `Bearer ${args.token}`,
						Accept: "application/json",
					},
				})
			} catch {
				continue
			}
			if (!res.ok) {
				this.logDcVerbose(
					`DC passport view=${view} HTTP ${res.status} project=${projectUuid.slice(0, 12)}`
				)
				continue
			}
			let json: unknown
			try {
				json = await res.json()
			} catch {
				continue
			}
			const certificateUrl = parseDoconchainPassportCertificateUrl(json)
			if (certificateUrl) {
				this.logDcVerbose(
					`DC passport certificate URL from view=${view} project=${projectUuid.slice(0, 12)}`
				)
				return { certificateUrl, view }
			}
		}

		return { certificateUrl: null, view: null }
	}

	/**
	 * `GET /api/v2/my/profile` → `data.uuid` (DOC Verify `user_uuid`).
	 * @see https://stg-api2.doconchain.com — Account Profile / Get User Profile Information
	 */
	private parseDoconchainProfileUuid(json: unknown): string | null {
		if (!json || typeof json !== "object") return null
		const root = json as Record<string, unknown>
		const data =
			root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : root
		const uuid = data.uuid
		if (typeof uuid === "string" && uuid.trim().length >= 6) return uuid.trim()
		return null
	}

	async fetchMyProfileUuid(token: string): Promise<{
		uuid: string | null
		unauthorized: boolean
		httpStatus: number | null
	}> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || token.startsWith("mock_dc_token_")) {
			return { uuid: null, unauthorized: false, httpStatus: null }
		}

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const url = `${apiV2}/my/profile?user_type=ENTERPRISE_API`
		try {
			const res = await fetch(url, {
				headers: {
					Authorization: `Bearer ${token}`,
					Accept: "application/json",
				},
			})
			if (!res.ok) {
				const body = (await res.text()).slice(0, 160)
				this.log.warn(
					`DC my/profile for verify user_uuid: HTTP ${res.status} token=${this.formatBearerForLogs(token)} body=${body}`
				)
				return {
					uuid: null,
					unauthorized: res.status === 401,
					httpStatus: res.status,
				}
			}
			const json: unknown = await res.json()
			const uuid = this.parseDoconchainProfileUuid(json)
			if (!uuid) {
				this.log.warn(
					`DC my/profile OK but no data.uuid (${this.payloadKeysForLog(json)}) token=${this.formatBearerForLogs(token)}`
				)
			}
			return { uuid, unauthorized: false, httpStatus: res.status }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`DC my/profile failed: ${msg.slice(0, 160)}`)
			return { uuid: null, unauthorized: false, httpStatus: null }
		}
	}

	/**
	 * Resolves DocOnChain `user_uuid` for DOC Verify (`POST …/verifications/document/verify`).
	 * This is the profile `uuid` from `GET /api/v2/my/profile`, not `DOCONCHAIN_ORGANIZATION_UUID`.
	 *
	 * When `unauthorized` is true, the Bearer was rejected (common after another worker reminted
	 * and DocOnChain revoked the memory-cached opaque token). Callers should clear the cache and
	 * remint once before failing verification.
	 */
	async resolveDoconchainVerifyUserUuid(token: string): Promise<{
		uuid: string | null
		unauthorized: boolean
	}> {
		const fromEnv = env.DOCONCHAIN_VERIFY_USER_UUID?.trim()
		if (fromEnv) return { uuid: fromEnv, unauthorized: false }

		const fromProfile = await this.fetchMyProfileUuid(token)
		if (fromProfile.uuid) return { uuid: fromProfile.uuid, unauthorized: false }

		const fromJwt = parseDoconchainUserUuidFromToken(token)
		if (fromJwt) return { uuid: fromJwt, unauthorized: false }

		return { uuid: null, unauthorized: fromProfile.unauthorized }
	}

	private asRecord(value: unknown): Record<string, unknown> | null {
		if (!value || typeof value !== "object" || Array.isArray(value)) return null
		return value as Record<string, unknown>
	}

	private unwrapDoconchainData(json: unknown): unknown {
		const root = this.asRecord(json)
		if (!root) return json
		if ("data" in root) return root.data
		return json
	}

	private parseDoconchainMemberRows(json: unknown): Array<Record<string, unknown>> {
		return collectMemberRows(collectMemberListCandidates(json))
	}

	private readStringField(record: Record<string, unknown>, ...keys: string[]): string | null {
		for (const key of keys) {
			const value = record[key]
			if (typeof value === "string" && value.trim()) return value.trim()
			if (typeof value === "number" && Number.isFinite(value)) return String(value)
		}
		return null
	}

	private readNumberField(record: Record<string, unknown>, ...keys: string[]): number | null {
		for (const key of keys) {
			const value = record[key]
			if (typeof value === "number" && Number.isFinite(value)) return value
			if (typeof value === "string" && value.trim() !== "") {
				const n = Number(value)
				if (Number.isFinite(n)) return n
			}
		}
		return null
	}

	private parseOrganizationsList(json: unknown): Array<Record<string, unknown>> {
		const unwrapped = this.unwrapDoconchainData(json)
		if (Array.isArray(unwrapped)) {
			return unwrapped.filter(
				(item): item is Record<string, unknown> => !!item && typeof item === "object"
			)
		}
		const record = this.asRecord(unwrapped)
		if (!record) return []
		for (const key of ["organizations", "organization", "items", "rows"] as const) {
			const value = record[key]
			if (Array.isArray(value)) {
				return value.filter(
					(item): item is Record<string, unknown> => !!item && typeof item === "object"
				)
			}
			const nested = this.asRecord(value)
			if (nested) return [nested]
		}
		if (this.readStringField(record, "id", "uuid", "name")) return [record]
		return []
	}

	private parseOrganizationCredits(
		json: unknown,
		options?: { organizationId?: string | null; organizationUuid?: string | null }
	): {
		total: number
		used: number
		remaining: number
		organization: Record<string, unknown> | null
	} | null {
		const unwrapped = this.unwrapDoconchainData(json)
		const candidates: Array<Record<string, unknown>> = []
		if (Array.isArray(unwrapped)) {
			for (const item of unwrapped) {
				if (item && typeof item === "object" && !Array.isArray(item)) {
					candidates.push(item as Record<string, unknown>)
				}
			}
		} else {
			const record = this.asRecord(unwrapped) ?? this.asRecord(json)
			if (record) {
				const nestedList = record.organizations ?? record.items ?? record.rows
				if (Array.isArray(nestedList)) {
					for (const item of nestedList) {
						if (item && typeof item === "object" && !Array.isArray(item)) {
							candidates.push(item as Record<string, unknown>)
						}
					}
				} else {
					candidates.push(record)
				}
			}
		}
		if (candidates.length === 0) return null

		const configuredId = options?.organizationId?.trim() || null
		const configuredUuid = options?.organizationUuid?.trim() || null
		const matched =
			candidates.find(org => {
				const id = this.readStringField(org, "id", "organization_id", "organizationId")
				const uuid = this.readStringField(org, "uuid", "organization_uuid", "organizationUuid")
				return (
					(configuredId !== null && (id === configuredId || uuid === configuredId)) ||
					(configuredUuid !== null && (uuid === configuredUuid || id === configuredUuid))
				)
			}) ?? candidates[0]
		if (!matched) return null

		const total = this.readNumberField(matched, "total_credits", "totalCredits", "total")
		const used = this.readNumberField(matched, "used_credits", "usedCredits", "used")
		const remaining = this.readNumberField(
			matched,
			"remaining_credits",
			"remainingCredits",
			"remaining"
		)
		if (total === null && used === null && remaining === null) {
			// Some envelopes nest credits one level deeper.
			const nested = this.asRecord(matched.credits ?? matched.credit)
			if (nested) {
				const nestedTotal = this.readNumberField(nested, "total_credits", "totalCredits", "total")
				const nestedUsed = this.readNumberField(nested, "used_credits", "usedCredits", "used")
				const nestedRemaining = this.readNumberField(
					nested,
					"remaining_credits",
					"remainingCredits",
					"remaining"
				)
				if (nestedTotal === null && nestedUsed === null && nestedRemaining === null) return null
				const resolvedTotal =
					nestedTotal ??
					(nestedUsed !== null && nestedRemaining !== null ? nestedUsed + nestedRemaining : 0)
				const resolvedUsed =
					nestedUsed ??
					(nestedRemaining !== null ? Math.max(0, resolvedTotal - nestedRemaining) : 0)
				const resolvedRemaining = nestedRemaining ?? Math.max(0, resolvedTotal - resolvedUsed)
				return {
					total: resolvedTotal,
					used: resolvedUsed,
					remaining: resolvedRemaining,
					organization: matched,
				}
			}
			return null
		}

		const resolvedTotal = total ?? (used !== null && remaining !== null ? used + remaining : 0)
		const resolvedUsed = used ?? (remaining !== null ? Math.max(0, resolvedTotal - remaining) : 0)
		const resolvedRemaining = remaining ?? Math.max(0, resolvedTotal - resolvedUsed)
		return {
			total: resolvedTotal,
			used: resolvedUsed,
			remaining: resolvedRemaining,
			organization: matched,
		}
	}

	/**
	 * `GET /api/v2/organizations?user_type=ENTERPRISE_API`
	 * @see https://doconchain.readme.io/reference/get_api-v2-organizations
	 */
	async fetchOrganizations(token: string): Promise<Array<Record<string, unknown>>> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || token.startsWith("mock_dc_token_")) return []

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const url = `${apiV2}/organizations?user_type=ENTERPRISE_API`
		const res = await fetch(url, {
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: "application/json",
			},
		})
		const raw = await res.text()
		if (!res.ok) {
			throw new Error(`DC organizations HTTP ${res.status}: ${raw.slice(0, 200)}`)
		}
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			throw new Error(`DC organizations returned non-JSON: ${raw.slice(0, 120)}`)
		}
		return this.parseOrganizationsList(json)
	}

	/**
	 * `GET /api/v2/organizations/credits`
	 * Real DC staging returns `{ message, data: [{ id, uuid, name, total_credits, remaining_credits, ... }] }`.
	 * @see https://doconchain.readme.io/reference/get_api-v2-organizations-credits
	 */
	async fetchOrganizationCredits(
		token: string,
		options?: { organizationId?: string | null; organizationUuid?: string | null }
	): Promise<{
		total: number
		used: number
		remaining: number
		organization: Record<string, unknown> | null
	} | null> {
		const baseUrl = env.DOCONCHAIN_API_URL
		if (!baseUrl?.trim() || token.startsWith("mock_dc_token_")) return null

		const apiV2 = this.doconchainApiV2Prefix(baseUrl)
		const urls = [
			`${apiV2}/organizations/credits?user_type=ENTERPRISE_API`,
			`${apiV2}/organizations/credits`,
		]
		let lastError = "unknown"
		for (const url of urls) {
			const res = await fetch(url, {
				headers: {
					Authorization: `Bearer ${token}`,
					Accept: "application/json",
				},
			})
			const raw = await res.text()
			if (!res.ok) {
				lastError = `HTTP ${res.status}: ${raw.slice(0, 160)}`
				continue
			}
			let json: unknown = null
			try {
				json = raw ? JSON.parse(raw) : null
			} catch {
				lastError = `non-JSON: ${raw.slice(0, 120)}`
				continue
			}
			const credits = this.parseOrganizationCredits(json, options)
			if (credits) return credits
			lastError = "response missing credit fields"
		}
		throw new Error(`DC organization credits failed: ${lastError}`)
	}

	private toParentOrganizationDto(matched: Record<string, unknown> | null): {
		id: string
		name: string
		type: string | null
		createdAt: string | null
		updatedAt: string | null
	} | null {
		if (!matched) return null
		return {
			id:
				this.readStringField(matched, "id", "organization_id", "organizationId", "uuid") ??
				"unknown",
			name:
				this.readStringField(matched, "name", "organization_name", "organizationName") ??
				"DocOnChain organization",
			type: this.readStringField(matched, "type", "user_type", "userType"),
			createdAt: this.readStringField(matched, "created_at", "createdAt"),
			updatedAt: this.readStringField(matched, "updated_at", "updatedAt"),
		}
	}

	/**
	 * Parent DocOnChain organization + credit balance for admin sub-org management.
	 * Uses org email token; prefers `DOCONCHAIN_ORGANIZATION_ID` / `DOCONCHAIN_ORGANIZATION_UUID`.
	 * Retries once with a freshly minted token when DocOnChain returns 401 (stale cache).
	 */
	async fetchParentOrganizationOverview(): Promise<{
		organization: {
			id: string
			name: string
			type: string | null
			createdAt: string | null
			updatedAt: string | null
		} | null
		credits: { total: number; used: number; remaining: number } | null
		error: string | null
	}> {
		const cached = this.parentOrganizationOverviewCache
		if (cached && Date.now() < cached.expiresAt) {
			return cached.value
		}
		if (this.parentOrganizationOverviewInflight) {
			return this.parentOrganizationOverviewInflight
		}

		this.parentOrganizationOverviewInflight = this.fetchParentOrganizationOverviewUncached()
			.then(value => {
				this.parentOrganizationOverviewCache = {
					expiresAt: Date.now() + ADMIN_ORG_OVERVIEW_CACHE_MS,
					value,
				}
				return value
			})
			.finally(() => {
				this.parentOrganizationOverviewInflight = null
			})
		return this.parentOrganizationOverviewInflight
	}

	private async fetchParentOrganizationOverviewUncached(): Promise<{
		organization: {
			id: string
			name: string
			type: string | null
			createdAt: string | null
			updatedAt: string | null
		} | null
		credits: { total: number; used: number; remaining: number } | null
		error: string | null
	}> {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		if (!env.DOCONCHAIN_API_URL?.trim()) {
			return {
				organization: null,
				credits: null,
				error: "DocOnChain is not configured (DOCONCHAIN_API_URL).",
			}
		}
		if (!orgEmail) {
			return {
				organization: null,
				credits: null,
				error: "DocOnChain org email is not configured (DOCONCHAIN_ORG_EMAIL).",
			}
		}

		try {
			let refreshToken = false
			for (let attempt = 0; attempt < 2; attempt++) {
				if (refreshToken) {
					await this.clearTokenCacheForEmail(orgEmail)
				}
				const token = await this.getAccessToken(orgEmail, {
					allowMock: false,
					allowOrgFallback: false,
					preferGenerated: true,
					forceParentCredentials: true,
				})
				const configuredId = env.DOCONCHAIN_ORGANIZATION_ID?.trim() ?? null
				const configuredUuid = env.DOCONCHAIN_ORGANIZATION_UUID?.trim() ?? null
				const matchOpts = {
					organizationId: configuredId,
					organizationUuid: configuredUuid,
				}

				const [orgsResult, creditsResult] = await Promise.allSettled([
					this.fetchOrganizations(token),
					this.fetchOrganizationCredits(token, matchOpts),
				])

				const orgs = orgsResult.status === "fulfilled" ? orgsResult.value : []
				const creditsPayload = creditsResult.status === "fulfilled" ? creditsResult.value : null
				const orgErrors: string[] = []
				if (orgsResult.status === "rejected") {
					orgErrors.push(
						orgsResult.reason instanceof Error
							? orgsResult.reason.message
							: String(orgsResult.reason)
					)
				}
				if (creditsResult.status === "rejected") {
					orgErrors.push(
						creditsResult.reason instanceof Error
							? creditsResult.reason.message
							: String(creditsResult.reason)
					)
				}

				const unauthorized = orgErrors.some(msg => this.isDoconchainUnauthorizedMessage(msg))
				if (unauthorized && attempt === 0) {
					this.log.warn(
						"DC parent organization overview got 401; clearing org token cache and retrying once"
					)
					refreshToken = true
					continue
				}

				const matchedFromList =
					orgs.find(org => {
						const id = this.readStringField(org, "id", "organization_id", "organizationId")
						const uuid = this.readStringField(org, "uuid", "organization_uuid", "organizationUuid")
						return (
							(configuredId !== null && (id === configuredId || uuid === configuredId)) ||
							(configuredUuid !== null && (uuid === configuredUuid || id === configuredUuid))
						)
					}) ??
					orgs[0] ??
					null

				const organization =
					this.toParentOrganizationDto(creditsPayload?.organization ?? null) ??
					this.toParentOrganizationDto(matchedFromList)

				const credits = creditsPayload
					? {
							total: creditsPayload.total,
							used: creditsPayload.used,
							remaining: creditsPayload.remaining,
						}
					: null

				let error: string | null = null
				if (!organization && !credits) {
					error = orgErrors[0] ?? "No DocOnChain organization found for this account."
				} else if (!credits && creditsResult.status === "rejected") {
					error =
						creditsResult.reason instanceof Error
							? creditsResult.reason.message
							: String(creditsResult.reason)
				} else if (
					!organization &&
					orgsResult.status === "rejected" &&
					!creditsPayload?.organization
				) {
					error =
						orgsResult.reason instanceof Error
							? orgsResult.reason.message
							: String(orgsResult.reason)
				}

				return {
					organization,
					credits,
					error,
				}
			}

			return {
				organization: null,
				credits: null,
				error: "DocOnChain parent organization overview failed after token refresh.",
			}
		} catch (e) {
			const message = e instanceof Error ? e.message : String(e)
			this.log.warn(`DC parent organization overview failed: ${message.slice(0, 200)}`)
			return {
				organization: null,
				credits: null,
				error: message.slice(0, 300),
			}
		}
	}

	private isDoconchainUnauthorizedMessage(message: string): boolean {
		return message.includes("401") || message.toLowerCase().includes("unauthorized")
	}

	/**
	 * Run a parent-org DocOnChain call; on 401 clear the cached JWT and remint once.
	 */
	private async withParentOrgAuthRetry<T>(operation: (token: string) => Promise<T>): Promise<T> {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		if (!orgEmail) {
			throw new Error("DocOnChain org email is not configured (DOCONCHAIN_ORG_EMAIL).")
		}
		try {
			return await operation(await this.getParentOrgAccessToken())
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (!this.isDoconchainUnauthorizedMessage(message)) throw err
			this.log.warn("DC parent-org API returned 401; clearing org token cache and retrying once")
			await this.clearTokenCacheForEmail(orgEmail)
			return operation(await this.getParentOrgAccessToken())
		}
	}

	private async withSubOrgAuthRetry<T>(
		subOrganizationUuid: string,
		doconchainOrganizationId: string,
		operation: (token: string) => Promise<T>
	): Promise<T> {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		if (!orgEmail) {
			throw new Error("DocOnChain org email is not configured (DOCONCHAIN_ORG_EMAIL).")
		}
		try {
			return await operation(
				await this.getSubOrgAccessToken(subOrganizationUuid, doconchainOrganizationId)
			)
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (!this.isDoconchainUnauthorizedMessage(message)) throw err
			this.log.warn("DC sub-org API returned 401; clearing org token cache and retrying once")
			await this.clearTokenCacheForEmail(orgEmail)
			return operation(
				await this.getSubOrgAccessToken(subOrganizationUuid, doconchainOrganizationId)
			)
		}
	}

	private async getSubOrgAccessToken(
		subOrganizationUuid: string,
		doconchainOrganizationId: string
	): Promise<string> {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		if (!baseUrl) {
			throw new Error("DocOnChain is not configured (DOCONCHAIN_API_URL).")
		}
		if (!orgEmail) {
			throw new Error("DocOnChain org email is not configured (DOCONCHAIN_ORG_EMAIL).")
		}
		const credentials = await resolveDoconchainApiCredentialsForSubOrganization(
			subOrganizationUuid,
			doconchainOrganizationId
		)
		if (!credentials?.clientKey || !credentials.clientSecret) {
			throw new Error(
				`No stored DocOnChain client credentials for sub-organization ${subOrganizationUuid}`
			)
		}
		const minted = await this.mintAndCacheTokenForEmail(
			orgEmail,
			baseUrl,
			credentials.clientKey,
			credentials.clientSecret
		)
		if ("token" in minted) return minted.token
		throw new Error(`Could not obtain DocOnChain sub-org token. Last failure: ${minted.failure}`)
	}

	/** True when parent credentials mint a real per-user JWT for `email` (no static/mock fallback). */
	async canMintParentTokenForEmail(email: string): Promise<boolean> {
		const baseUrl = env.DOCONCHAIN_API_URL?.trim()
		const trimmed = email.trim()
		if (!baseUrl || !trimmed) return false
		const credentials = await resolveDoconchainApiCredentialsForEmail(trimmed, { forceParent: true })
		if (!credentials?.clientKey || !credentials.clientSecret) return false
		const minted = await this.mintAndCacheTokenForEmail(
			trimmed,
			baseUrl,
			credentials.clientKey,
			credentials.clientSecret
		)
		return "token" in minted
	}

	private async getParentOrgAccessToken(): Promise<string> {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		if (!env.DOCONCHAIN_API_URL?.trim()) {
			throw new Error("DocOnChain is not configured (DOCONCHAIN_API_URL).")
		}
		if (!orgEmail) {
			throw new Error("DocOnChain org email is not configured (DOCONCHAIN_ORG_EMAIL).")
		}
		return this.getAccessToken(orgEmail, {
			allowMock: false,
			allowOrgFallback: false,
			preferGenerated: true,
			forceParentCredentials: true,
		})
	}

	private parentOrganizationUuidForCreate(): string {
		const uuid = env.DOCONCHAIN_ORGANIZATION_UUID?.trim()
		if (uuid) return uuid
		throw new Error(
			"DocOnChain parent organization UUID is required (DOCONCHAIN_ORGANIZATION_UUID). DocOnChain rejects numeric organization_id for create."
		)
	}

	private decodeBase64Photo(photo: { filename: string; contentType: string; base64: string }): {
		filename: string
		contentType: string
		data: Buffer
	} {
		const raw = photo.base64.includes(",") ? photo.base64.split(",").pop()! : photo.base64
		const data = Buffer.from(raw, "base64")
		if (data.length === 0) {
			throw new Error("Photo file is empty")
		}
		if (data.length > 5 * 1024 * 1024) {
			throw new Error("Photo must be 5MB or smaller")
		}
		return {
			filename: photo.filename.trim() || "logo.png",
			contentType: photo.contentType.trim() || "image/png",
			data,
		}
	}

	/**
	 * `POST /api/v2/organizations/sub?user_type=ENTERPRISE_API`
	 * Multipart fields: name, address, sub_organization_type_name, organization_uuid (UUID), optional photo.
	 * @see https://doconchain.readme.io/reference/post_api-v2-organizations-sub
	 */
	async createSubOrganization(input: {
		name: string
		address: string
		subOrganizationTypeName: string
		photo?: { filename: string; contentType: string; base64: string }
	}): Promise<DoconchainSubOrganization> {
		const organizationUuid = this.parentOrganizationUuidForCreate()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const fields = {
			name: input.name.trim(),
			address: input.address.trim(),
			sub_organization_type_name: input.subOrganizationTypeName.trim(),
			organization_uuid: organizationUuid,
		}
		const files = input.photo ? { photo: this.decodeBase64Photo(input.photo) } : undefined
		const body = buildDoconchainMultipartBody(boundary, fields, files)
		const url = `${apiV2}/organizations/sub?user_type=ENTERPRISE_API`
		this.log.log(
			`DC create sub-org name=${fields.name} type=${fields.sub_organization_type_name} parent=${organizationUuid.slice(0, 8)}… photo=${Boolean(files)}`
		)
		const { res, raw } = await this.withParentOrgAuthRetry(async token => {
			const response = await fetch(url, {
				method: "POST",
				headers: {
					"Authorization": `Bearer ${token}`,
					"user-token": token,
					"Accept": "application/json",
					"Content-Type": `multipart/form-data; boundary=${boundary}`,
				},
				body,
			})
			const text = await response.text()
			if (response.status === 401) {
				throw new Error(`DC create sub-organization failed (401): ${text.slice(0, 200)}`)
			}
			return { res: response, raw: text }
		})
		if (!res.ok) {
			let detail = raw.slice(0, 400)
			try {
				const errJson: unknown = raw ? JSON.parse(raw) : null
				const errRoot = this.asRecord(errJson)
				const errors = errRoot?.errors
				if (Array.isArray(errors) && errors[0] && typeof errors[0] === "object") {
					const first = errors[0] as Record<string, unknown>
					const msg = this.readStringField(first, "message")
					const field = this.readStringField(first, "field")
					if (msg) detail = field ? `${field}: ${msg}` : msg
				} else if (typeof errRoot?.error === "string") {
					detail = errRoot.error
				} else if (typeof errRoot?.message === "string") {
					detail = errRoot.message
				}
			} catch {
				// keep raw snippet
			}
			throw new Error(`DC create sub-organization failed (${res.status}): ${detail}`)
		}
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			throw new Error(`DC create sub-organization returned non-JSON: ${raw.slice(0, 120)}`)
		}
		const unwrapped = this.unwrapDoconchainData(json)
		const root = this.asRecord(unwrapped) ?? this.asRecord(json)
		const subData =
			this.asRecord(root?.sub_org_data) ??
			this.asRecord(root?.sub_organization) ??
			this.asRecord(root?.data) ??
			(this.readStringField(root ?? {}, "id", "uuid", "name") ? root : null)
		if (!subData) {
			throw new Error("DC create sub-organization response missing sub-org data")
		}
		const typeById = new Map<string, string>()
		const typeId = this.readStringField(
			subData,
			"sub_organization_type_id",
			"subOrganizationTypeId"
		)
		if (typeId) typeById.set(typeId, input.subOrganizationTypeName.trim())
		const mapped = this.mapDoconchainSubOrg(subData, typeById, new Map())
		const extracted = this.extractDoconchainClientCredentials(root, subData)
		const credentials = {
			clientKey: extracted.clientKey ?? mapped.clientKey ?? mapped.clientId,
			clientSecret: extracted.clientSecret ?? mapped.clientSecret,
		}
		for (const delayMs of SUB_ORG_CREDENTIAL_RECOVERY_DELAYS_MS) {
			if (credentials.clientKey && credentials.clientSecret) break
			if (delayMs > 0) await sleep(delayMs)
			const recovered = await this.recoverCreatedSubOrganizationCredentials(mapped, apiV2)
			credentials.clientKey = credentials.clientKey ?? recovered.clientKey
			credentials.clientSecret = credentials.clientSecret ?? recovered.clientSecret
		}
		this.log.log(
			`DC create sub-org ok uuid=${mapped.uuid.slice(0, 8)}… credentials=${credentials.clientKey ? "present" : "missing"}`
		)
		if (!credentials.clientKey || !credentials.clientSecret) {
			this.log.warn(
				`DC create sub-org missing credentials (key=${Boolean(credentials.clientKey)} secret=${Boolean(
					credentials.clientSecret
				)}) status=${res.status} rootKeys=[${Object.keys(root ?? {}).join(",")}] subKeys=[${Object.keys(
					subData
				).join(",")}]`
			)
		}
		this.invalidateAdminOrganizationCaches()
		return {
			...mapped,
			name: mapped.name || input.name.trim(),
			address: mapped.address ?? input.address.trim(),
			type: mapped.type ?? input.subOrganizationTypeName.trim(),
			photoUrl:
				mapped.photoUrl ||
				this.readStringField(subData, "photo_url", "photoUrl", "photo", "avatar"),
			clientId: credentials.clientKey ?? mapped.clientId,
			clientKey: credentials.clientKey ?? mapped.clientKey,
			clientSecret: credentials.clientSecret ?? mapped.clientSecret,
		}
	}

	/**
	 * DocOnChain sometimes omits client credentials from the create response; the sub-org
	 * detail or list endpoints may still expose them, so check those before rolling back.
	 */
	private async recoverCreatedSubOrganizationCredentials(
		created: DoconchainSubOrganization,
		apiV2: string
	): Promise<{ clientKey: string | null; clientSecret: string | null }> {
		let clientKey: string | null = null
		let clientSecret: string | null = null
		const remoteUuid = created.uuid?.trim() || created.id?.trim()

		if (remoteUuid) {
			try {
				const url = `${apiV2}/organizations/sub/${encodeURIComponent(remoteUuid)}?user_type=ENTERPRISE_API`
				const raw = await this.withParentOrgAuthRetry(async token => {
					const res = await fetch(url, {
						headers: {
							"Authorization": `Bearer ${token}`,
							"user-token": token,
							"Accept": "application/json",
						},
					})
					const text = await res.text()
					if (!res.ok) {
						throw new Error(`DC sub-organization detail HTTP ${res.status}: ${text.slice(0, 200)}`)
					}
					return text
				})
				const found = this.findDoconchainClientCredentials(raw ? JSON.parse(raw) : null)
				clientKey = found.clientKey
				clientSecret = found.clientSecret
			} catch (err) {
				this.log.warn(
					`DC sub-org detail credential lookup failed for ${remoteUuid.slice(0, 8)}…: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			}
		}

		if (!clientKey || !clientSecret) {
			try {
				this.invalidateAdminOrganizationCaches()
				const live = await this.fetchSubOrganizations()
				const match = live.find(
					org =>
						(remoteUuid && (org.uuid === remoteUuid || org.id === remoteUuid)) ||
						(created.id && org.id === created.id)
				)
				clientKey = clientKey ?? match?.clientKey ?? match?.clientId ?? null
				clientSecret = clientSecret ?? match?.clientSecret ?? null
			} catch (err) {
				this.log.warn(
					`DC sub-org list credential lookup failed: ${err instanceof Error ? err.message : String(err)}`
				)
			}
		}

		this.log.log(
			`DC create sub-org credential recovery key=${Boolean(clientKey)} secret=${Boolean(clientSecret)}`
		)
		return { clientKey, clientSecret }
	}

	/** Pull client key/secret from create-sub-org response (field names and nesting vary by DC version). */
	private extractDoconchainClientCredentials(
		root: Record<string, unknown> | null,
		subData: Record<string, unknown>
	): { clientKey: string | null; clientSecret: string | null } {
		const fromRoot = this.findDoconchainClientCredentials(root)
		const fromSub = this.findDoconchainClientCredentials(subData)
		return {
			clientKey: fromRoot.clientKey ?? fromSub.clientKey,
			clientSecret: fromRoot.clientSecret ?? fromSub.clientSecret,
		}
	}

	private findDoconchainClientCredentials(
		node: unknown,
		depth = 0
	): { clientKey: string | null; clientSecret: string | null } {
		if (!node || depth > 6) return { clientKey: null, clientSecret: null }
		if (Array.isArray(node)) {
			let clientKey: string | null = null
			let clientSecret: string | null = null
			for (const item of node) {
				const found = this.findDoconchainClientCredentials(item, depth + 1)
				clientKey = clientKey ?? found.clientKey
				clientSecret = clientSecret ?? found.clientSecret
				if (clientKey && clientSecret) return { clientKey, clientSecret }
			}
			return { clientKey, clientSecret }
		}
		const record = this.asRecord(node)
		if (!record) return { clientKey: null, clientSecret: null }
		let clientKey = this.readStringField(
			record,
			"client_key",
			"clientKey",
			"api_key",
			"apiKey",
			"app_key",
			"appKey"
		)
		let clientSecret = this.readStringField(
			record,
			"client_secret",
			"clientSecret",
			"api_secret",
			"apiSecret",
			"app_secret",
			"appSecret"
		)
		if (clientKey && clientSecret) return { clientKey, clientSecret }
		for (const value of Object.values(record)) {
			const found = this.findDoconchainClientCredentials(value, depth + 1)
			clientKey = clientKey ?? found.clientKey
			clientSecret = clientSecret ?? found.clientSecret
			if (clientKey && clientSecret) return { clientKey, clientSecret }
		}
		return { clientKey, clientSecret }
	}

	/**
	 * `DELETE /api/v2/organizations/sub/:uuid?user_type=ENTERPRISE_API`
	 * Only succeeds when the sub-organization has no members/admins.
	 * @see https://doconchain.readme.io/reference/delete_api-v2-organizations-sub-uuid
	 */
	async deleteSubOrganization(subOrganizationUuid: string): Promise<{ message: string | null }> {
		const uuid = subOrganizationUuid.trim()
		if (!uuid) throw new Error("Sub-organization UUID is required")
		const token = await this.getParentOrgAccessToken()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const url = `${apiV2}/organizations/sub/${encodeURIComponent(uuid)}?user_type=ENTERPRISE_API`
		this.log.log(`DC delete sub-org uuid=${uuid.slice(0, 8)}…`)
		const res = await fetch(url, {
			method: "DELETE",
			headers: {
				"Authorization": `Bearer ${token}`,
				"user-token": token,
				"Accept": "application/json",
			},
		})
		const raw = await res.text()
		if (!res.ok) {
			let detail = raw.slice(0, 400)
			try {
				const errJson: unknown = raw ? JSON.parse(raw) : null
				const errRoot = this.asRecord(errJson)
				const errors = errRoot?.errors
				if (Array.isArray(errors) && errors[0] && typeof errors[0] === "object") {
					const first = errors[0] as Record<string, unknown>
					const msg = this.readStringField(first, "message")
					if (msg) detail = msg
				} else if (typeof errRoot?.message === "string") {
					detail = errRoot.message
				} else if (typeof errRoot?.error === "string") {
					detail = errRoot.error
				}
			} catch {
				// keep raw snippet
			}
			if (res.status === 409) {
				throw new Error(
					`Sub-organization still has members or admins and cannot be deleted (${detail})`
				)
			}
			throw new Error(`DC delete sub-organization failed (${res.status}): ${detail}`)
		}
		let message: string | null = null
		try {
			const json: unknown = raw ? JSON.parse(raw) : null
			const root = this.asRecord(json)
			message = this.readStringField(root ?? {}, "message")
		} catch {
			// non-JSON success body is fine
		}
		this.invalidateAdminOrganizationCaches()
		return { message }
	}

	/**
	 * `POST /api/v2/organizations/transfer/credits?user_type=ENTERPRISE_API`
	 * Multipart: sub_org_uuid, credits.
	 * @see https://doconchain.readme.io/reference/post_api-v2-organizations-transfer-credits
	 */
	async transferCreditsToSubOrganization(args: {
		subOrganizationUuid: string
		credits: number
	}): Promise<{
		success: boolean
		message: string | null
		parentOrgUuid: string | null
		subOrganizationUuid: string | null
		transferredCredits: number | null
		remainingCredits: number | null
	}> {
		const subOrgUuid = args.subOrganizationUuid.trim()
		const credits = Math.floor(args.credits)
		if (!subOrgUuid) throw new Error("Sub-organization UUID is required")
		if (!Number.isFinite(credits) || credits < 1) {
			throw new Error("Credits must be a positive integer")
		}
		const token = await this.getParentOrgAccessToken()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const boundary = `QLDC${randomUUID().replace(/-/g, "")}`
		const body = buildDoconchainMultipartBody(boundary, {
			sub_org_uuid: subOrgUuid,
			credits: String(credits),
		})
		const url = `${apiV2}/organizations/transfer/credits?user_type=ENTERPRISE_API`
		this.log.log(`DC transfer credits=${credits} → sub=${subOrgUuid.slice(0, 8)}…`)
		const res = await fetch(url, {
			method: "POST",
			headers: {
				"Authorization": `Bearer ${token}`,
				"user-token": token,
				"Accept": "application/json",
				"Content-Type": `multipart/form-data; boundary=${boundary}`,
			},
			body,
		})
		const raw = await res.text()
		let json: unknown = null
		try {
			json = raw ? JSON.parse(raw) : null
		} catch {
			json = null
		}
		const root = this.asRecord(json)
		if (!res.ok) {
			let detail = raw.slice(0, 400)
			if (typeof root?.message === "string") detail = root.message
			else if (typeof root?.error === "string") detail = root.error
			throw new Error(`DC transfer credits failed (${res.status}): ${detail}`)
		}
		if (root && root.success === false) {
			const message = this.readStringField(root, "message", "error") ?? "Credit transfer failed"
			throw new Error(message)
		}
		const data = this.asRecord(root?.data) ?? root
		this.invalidateAdminOrganizationCaches()
		return {
			success: root?.success !== false,
			message: this.readStringField(root ?? {}, "message"),
			parentOrgUuid: this.readStringField(data ?? {}, "parent_org_uuid", "parentOrgUuid"),
			subOrganizationUuid: this.readStringField(
				data ?? {},
				"sub_org_uuid",
				"subOrgUuid",
				"sub_organization_uuid",
				"subOrganizationUuid"
			),
			transferredCredits: this.readNumberField(
				data ?? {},
				"transferred_credits",
				"transferredCredits"
			),
			remainingCredits: this.readNumberField(data ?? {}, "remaining_credits", "remainingCredits"),
		}
	}

	private parseSubOrganizationTypes(json: unknown): Array<{
		id: string
		name: string
		description: string | null
	}> {
		const unwrapped = this.unwrapDoconchainData(json)
		const rows = Array.isArray(unwrapped)
			? unwrapped
			: Array.isArray(this.asRecord(unwrapped)?.data)
				? (this.asRecord(unwrapped)!.data as unknown[])
				: []
		return rows
			.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
			.map(item => ({
				id: this.readStringField(item, "id") ?? "",
				name: this.readStringField(item, "name") ?? "Unknown",
				description: this.readStringField(item, "description"),
			}))
			.filter(item => item.id && item.name)
	}

	private mapDoconchainSubOrg(
		row: Record<string, unknown>,
		typeById: Map<string, string>,
		creditsById: Map<string, { total: number; remaining: number }>
	): DoconchainSubOrganization {
		const rawId = this.readStringField(row, "id") ?? ""
		const uuidField =
			this.readStringField(row, "uuid", "organization_uuid", "organizationUuid") ?? ""
		const nestedOrg = this.asRecord(row.organization) ?? this.asRecord(row.org)
		const numericId = pickNumericDoconchainId(
			rawId,
			this.readStringField(row, "organization_id", "organizationId", "org_id"),
			nestedOrg ? this.readStringField(nestedOrg, "id", "organization_id", "organizationId") : null
		)
		const id = numericId || rawId || uuidField
		const uuid = uuidField || (isNumericDoconchainId(rawId) ? uuidField : rawId) || id
		const typeId = this.readStringField(row, "sub_organization_type_id", "subOrganizationTypeId")
		const typeName =
			this.readStringField(row, "type", "sub_organization_type_name", "subOrganizationTypeName") ??
			(typeId ? (typeById.get(typeId) ?? null) : null)
		const credit = creditsById.get(id) ?? creditsById.get(uuid)
		return {
			id,
			uuid,
			name: this.readStringField(row, "name") ?? "Untitled",
			address: this.readStringField(row, "address"),
			type: typeName,
			status: this.readStringField(row, "status"),
			photoUrl: this.readStringField(row, "photo", "photo_url", "photoUrl", "avatar"),
			totalCredits: credit?.total ?? this.readNumberField(row, "total_credits", "totalCredits"),
			remainingCredits:
				credit?.remaining ?? this.readNumberField(row, "remaining_credits", "remainingCredits"),
			createdAt: this.readStringField(row, "created_at", "createdAt"),
			updatedAt: this.readStringField(row, "updated_at", "updatedAt"),
			clientId: this.readStringField(row, "client_id", "clientId", "client_key", "clientKey"),
			clientKey: this.readStringField(row, "client_key", "clientKey", "client_id", "clientId"),
			clientSecret: this.readStringField(
				row,
				"client_secret",
				"clientSecret",
				"secret",
				"api_secret",
				"apiSecret"
			),
		}
	}

	/**
	 * `GET /api/v2/sub-organization/types?user_type=ENTERPRISE_API`
	 */
	async fetchSubOrganizationTypes(): Promise<
		Array<{ id: string; name: string; description: string | null }>
	> {
		const cached = this.subOrganizationTypesCache
		if (cached && Date.now() < cached.expiresAt) {
			return cached.value
		}
		if (this.subOrganizationTypesInflight) {
			return this.subOrganizationTypesInflight
		}

		this.subOrganizationTypesInflight = this.fetchSubOrganizationTypesUncached()
			.then(value => {
				this.subOrganizationTypesCache = {
					expiresAt: Date.now() + ADMIN_ORG_OVERVIEW_CACHE_MS,
					value,
				}
				return value
			})
			.finally(() => {
				this.subOrganizationTypesInflight = null
			})
		return this.subOrganizationTypesInflight
	}

	private async fetchSubOrganizationTypesUncached(): Promise<
		Array<{ id: string; name: string; description: string | null }>
	> {
		const token = await this.getParentOrgAccessToken()
		const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
		const url = `${apiV2}/sub-organization/types?user_type=ENTERPRISE_API`
		const res = await fetch(url, {
			headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
		})
		const raw = await res.text()
		if (!res.ok)
			throw new Error(`DC sub-organization types HTTP ${res.status}: ${raw.slice(0, 200)}`)
		return this.parseSubOrganizationTypes(raw ? JSON.parse(raw) : null)
	}

	/**
	 * `GET /api/v2/organizations/sub?user_type=ENTERPRISE_API`
	 * Enriched with credit balances from `GET /api/v2/organizations/credits`.
	 */
	async fetchSubOrganizations(): Promise<DoconchainSubOrganization[]> {
		const cached = this.subOrganizationsCache
		if (cached && Date.now() < cached.expiresAt) {
			return cached.value
		}
		if (this.subOrganizationsInflight) {
			return this.subOrganizationsInflight
		}

		this.subOrganizationsInflight = this.fetchSubOrganizationsUncached()
			.then(value => {
				this.subOrganizationsCache = {
					expiresAt: Date.now() + ADMIN_ORG_OVERVIEW_CACHE_MS,
					value,
				}
				return value
			})
			.finally(() => {
				this.subOrganizationsInflight = null
			})
		return this.subOrganizationsInflight
	}

	private async fetchSubOrganizationsUncached(): Promise<DoconchainSubOrganization[]> {
		return this.withParentOrgAuthRetry(async token => {
			const apiV2 = this.doconchainApiV2Prefix(env.DOCONCHAIN_API_URL!)
			const configuredId = env.DOCONCHAIN_ORGANIZATION_ID?.trim() ?? null
			const configuredUuid = env.DOCONCHAIN_ORGANIZATION_UUID?.trim() ?? null

			const [listRes, types, creditsPayload] = await Promise.all([
				fetch(`${apiV2}/organizations/sub?user_type=ENTERPRISE_API`, {
					headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
				}),
				this.fetchSubOrganizationTypes().catch(() => []),
				this.fetchOrganizationCredits(token, {
					organizationId: configuredId,
					organizationUuid: configuredUuid,
				}).catch(() => null),
			])

			const listRaw = await listRes.text()
			if (!listRes.ok) {
				throw new Error(`DC sub-organizations HTTP ${listRes.status}: ${listRaw.slice(0, 200)}`)
			}
			const listJson: unknown = listRaw ? JSON.parse(listRaw) : null
			const unwrapped = this.unwrapDoconchainData(listJson)
			const rows = Array.isArray(unwrapped)
				? unwrapped
				: Array.isArray(this.asRecord(unwrapped)?.sub_organizations)
					? (this.asRecord(unwrapped)!.sub_organizations as unknown[])
					: []

			const typeById = new Map<string, string>()
			for (const t of types) {
				typeById.set(t.id, t.name)
			}

			const creditsById = new Map<string, { total: number; remaining: number }>()
			const parent = creditsPayload?.organization
			const nested = parent ? parent.sub_organizations : null
			if (Array.isArray(nested)) {
				for (const item of nested) {
					if (!item || typeof item !== "object") continue
					const sub = item as Record<string, unknown>
					const id = this.readStringField(sub, "id")
					const uuid = this.readStringField(sub, "uuid")
					const total = this.readNumberField(sub, "total_credits", "totalCredits")
					const remaining = this.readNumberField(sub, "remaining_credits", "remainingCredits")
					if (total === null && remaining === null) continue
					const payload = {
						total: total ?? remaining ?? 0,
						remaining: remaining ?? total ?? 0,
					}
					if (id) creditsById.set(id, payload)
					if (uuid) creditsById.set(uuid, payload)
				}
			}

			return rows
				.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
				.filter(item => !item.deleted_at)
				.map(item => this.mapDoconchainSubOrg(item, typeById, creditsById))
				.filter(item => item.id)
				.sort((a, b) => a.name.localeCompare(b.name))
		})
	}
}
