import { Injectable, Logger } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"
import { resolveAdobeSignCredentialsForEmail } from "./lib/resolve-adobe-sign-credentials"

export type AdobeSignAgreementSigner = {
	email: string
	name: string
	role?: "notary" | "principal" | "witness"
}

type AdobeSignErrorBody = { message?: string; code?: string }

export type AdobeSignAgreementStatus = {
	status: string
	participants: Array<{ email: string; name: string | null; status: string }>
	/** From the raw agreement GET — true once at least one field has been placed via Authoring. */
	hasFormFieldData: boolean
}

/** Backoff between retries of a 429, used when Adobe sends no Retry-After. */
export const ADOBE_THROTTLE_RETRY_DELAYS_MS = [1_000, 2_500, 5_000]
/** Cap on a server-supplied Retry-After so one call can't stall a request for minutes. */
const ADOBE_MAX_RETRY_AFTER_MS = 10_000

/** Parses Retry-After (delta-seconds or HTTP date) into a capped delay, or null if absent/invalid. */
export function adobeRetryAfterMs(res: Pick<Response, "headers">): number | null {
	const raw = res.headers.get("retry-after")?.trim()
	if (!raw) return null
	const seconds = Number(raw)
	if (Number.isFinite(seconds) && seconds >= 0) {
		return Math.min(seconds * 1000, ADOBE_MAX_RETRY_AFTER_MS)
	}
	const at = Date.parse(raw)
	if (Number.isFinite(at)) return Math.min(Math.max(at - Date.now(), 0), ADOBE_MAX_RETRY_AFTER_MS)
	return null
}

function formatAdobeSignApiError(status: number, body: unknown, fallback: string): string {
	if (body && typeof body === "object") {
		const b = body as AdobeSignErrorBody
		const code = b.code?.trim()
		const message = b.message?.trim()
		if (code && message) return `${fallback}: ${status} ${code} — ${message}`
		if (message) return `${fallback}: ${status} ${message}`
	}
	if (typeof body === "string" && body.trim()) {
		return `${fallback}: ${status} ${body.trim().slice(0, 240)}`
	}
	return `${fallback}: HTTP ${status}`
}

/**
 * Adobe dev support's suggested fix for the internal (licensed) signer being
 * stopped at Adobe's own login screen instead of signing straight through the
 * token-bearing URL: `nochrome` strips Adobe's page chrome for a clean embed,
 * `autologin` is meant to authenticate off the URL's own token instead of
 * prompting a separate Adobe login. Exact semantics unconfirmed by us —
 * relaying Adobe's naming as given; adjust if their behavior differs.
 */
function appendSigningUrlParams(rawUrl: string): string {
	try {
		const url = new URL(rawUrl)
		url.searchParams.set("nochrome", "true")
		url.searchParams.set("autologin", "true")
		return url.toString()
	} catch {
		return rawUrl
	}
}

/**
 * Adobe Acrobat Sign REST v6 wrapper, mirroring DocusignEsignService's public
 * surface so callers can branch on provider without caring about the vendor
 * shape (same pattern as DoconchainAdapterService / DocusignEsignService).
 *
 * No first-party Node SDK exists for Adobe Sign — plain fetch() calls, same
 * style as doconchain-adapter.service.ts.
 *
 * A few endpoints below are implemented against Adobe's documented v6 shape
 * but have not yet been exercised against a live sandbox (see proposal doc
 * section 6/7 — spike step). Flagged inline with VERIFY comments.
 */
@Injectable()
export class AdobeSignService {
	private readonly log = new Logger(AdobeSignService.name)

	constructor(
		private readonly auth: AdobeSignAuthService,
		private readonly subOrgTokenCache: AdobeSignSubOrgTokenCache
	) {}

	isConfigured(): boolean {
		return this.auth.isConfigured()
	}

	/**
	 * Adobe's "on behalf of" header — makes the call act as `actingUserEmail`
	 * instead of whichever account the OAuth token/Integration Key itself
	 * belongs to. Without this, every agreement is created/sent/signed under
	 * one fixed identity regardless of which ENP is actually notarizing —
	 * confirmed live as the root cause of the sender-identity auth block
	 * Adobe support flagged. Requires the calling credential to have
	 * account-level access (confirmed: our OAuth app's `isAccountAdmin: true`
	 * + `*:account` scopes) and the acting email to be a licensed user in the
	 * same Adobe Sign account — falls back to the fixed identity harmlessly
	 * (Adobe just ignores the header) if that user doesn't exist there yet.
	 *
	 * Header name/format per Adobe's docs is `x-api-user: email:<address>`
	 * (or `userid:<id>`) — NOT `x-api-user-email: <address>`, which Adobe
	 * silently ignores as an unrecognized header. That wrong name meant every
	 * call kept acting as the OAuth token's own identity regardless of
	 * `actingUserEmail`, so the "on behalf of" fix above never actually took
	 * effect despite testing clean (the agreement was created fine, just
	 * under the wrong sender).
	 */
	private async request(
		path: string,
		init: {
			method: string
			headers?: Record<string, string>
			body?: FormData | string
			actingUserEmail: string
		}
	): Promise<Response> {
		const actingEmail = init.actingUserEmail.trim()
		const apiUserHeader: Record<string, string> = actingEmail
			? { "x-api-user": `email:${actingEmail}` }
			: {}

		const creds = await resolveAdobeSignCredentialsForEmail(actingEmail, {
			forceParent: !actingEmail,
		})

		let baseUrl: string
		let headers: Record<string, string>
		if (creds?.source === "sub-org") {
			const accessToken = await this.subOrgTokenCache.getAccessToken(creds)
			baseUrl = creds.apiBaseUrl.replace(/\/$/, "")
			headers = { Authorization: `Bearer ${accessToken}`, ...init.headers, ...apiUserHeader }
		} else {
			baseUrl = this.auth.baseUrl
			headers = await this.auth.authHeaders({ ...init.headers, ...apiUserHeader })
		}

		const url = `${baseUrl}/api/rest/v6${path}`
		const send = () => fetch(url, { method: init.method, body: init.body, headers })
		let res = await send()

		// 429 (THROTTLING_TOO_FREQUENT_POLLING / high account load): Adobe rejected the call
		// without processing it, so retrying is safe for every method. Honor Retry-After when
		// given. After the last retry the 429 is returned as-is so callers format it as before.
		for (const fallbackDelayMs of ADOBE_THROTTLE_RETRY_DELAYS_MS) {
			if (res.status !== 429) break
			const delayMs = adobeRetryAfterMs(res) ?? fallbackDelayMs
			this.log.warn(
				`Adobe Sign ${init.method} ${path.split("?")[0]} throttled (429), retrying in ${delayMs}ms`
			)
			await res.body?.cancel().catch(() => undefined)
			await new Promise(resolve => setTimeout(resolve, delayMs))
			res = await send()
		}
		return res
	}

	private async requestJson<T>(
		path: string,
		init: { method: string; body?: unknown; actingUserEmail: string }
	): Promise<T> {
		const res = await this.request(path, {
			method: init.method,
			headers: init.body ? { "Content-Type": "application/json" } : undefined,
			body: init.body ? JSON.stringify(init.body) : undefined,
			actingUserEmail: init.actingUserEmail,
		})
		if (!res.ok) {
			const body = await res.json().catch(() => null)
			throw new Error(formatAdobeSignApiError(res.status, body, `Adobe Sign ${init.method} ${path} failed`))
		}
		return (await res.json()) as T
	}

	private buildParticipantSetsInfo(signers: AdobeSignAgreementSigner[]) {
		// Principal/witnesses at order:1, notary at order:2 — Adobe enforces order
		// groups sequentially (a higher order can't act until every lower order
		// finishes), same-order participants sign in parallel. This mirrors
		// QLegal's own "notary always signs last" rule at the vendor level too:
		// app-side gating (assertIenLiveNonNotaryPartiesComplete) only guards
		// QLegal's own API calls, not Adobe's own hosted authoring→signing
		// redirect inside the tab we hand off to Adobe — so Adobe itself has to
		// refuse to let the notary sign early, QLegal can't do it from outside.
		// DocuSign's equivalent (buildDocusignSignersFromQuicksign) is untouched.
		return signers.map(s => ({
			memberInfos: [{ email: s.email, name: s.name }],
			order: s.role === "notary" ? 2 : 1,
			role: "SIGNER" as const,
		}))
	}

	/** Draft agreement for IEN live, Adobe Sign path. Mirrors createDraftEnvelopeFromPdf. */
	async createDraftAgreementFromPdf(args: {
		pdf: Buffer
		documentName: string
		signers: AdobeSignAgreementSigner[]
		emailSubject?: string
		/**
		 * Where Adobe redirects a signer's browser after they finish their part.
		 * Pass adobeSignEmbeddedReturnUrl({kind:"sign", projectId}) — must be set
		 * here, at creation, not later (see postSignOption below).
		 */
		signReturnUrl?: string
		/** The ENP notarizing this document — every call for this agreement must
		 * act as the same identity (see request()'s x-api-user doc). */
		actingUserEmail: string
	}): Promise<{ agreementId: string }> {
		const filename = args.documentName.toLowerCase().endsWith(".pdf")
			? args.documentName
			: `${args.documentName}.pdf`

		const form = new FormData()
		form.append("File-Name", filename)
		form.append("File", new Blob([new Uint8Array(args.pdf)], { type: "application/pdf" }), filename)
		form.append("Mime-Type", "application/pdf")

		const uploadRes = await this.request("/transientDocuments", {
			method: "POST",
			body: form,
			actingUserEmail: args.actingUserEmail,
		})
		if (!uploadRes.ok) {
			const body = await uploadRes.json().catch(() => null)
			throw new Error(
				formatAdobeSignApiError(uploadRes.status, body, "Adobe Sign transientDocuments upload failed")
			)
		}
		const { transientDocumentId } = (await uploadRes.json()) as { transientDocumentId: string }
		if (!transientDocumentId) {
			throw new Error("Adobe Sign transientDocuments did not return a transientDocumentId")
		}

		const result = await this.requestJson<{ id: string }>("/agreements", {
			method: "POST",
			body: {
				fileInfos: [{ transientDocumentId }],
				name: args.emailSubject ?? `Please sign: ${filename}`,
				participantSetsInfo: this.buildParticipantSetsInfo(args.signers),
				signatureType: "ESIGN",
				state: "AUTHORING",
				// Confirmed 2026-08-21 against a real send + completed signature: this
				// redirect fires. Must be set here at creation — there is no equivalent
				// per-open param at signing-URL-fetch time the way DocuSign's
				// createRecipientView takes a fresh returnUrl per call, so one shared
				// redirect serves every signer on this agreement.
				postSignOption: args.signReturnUrl
					? { redirectDelay: 0, redirectUrl: args.signReturnUrl }
					: undefined,
			},
			actingUserEmail: args.actingUserEmail,
		})
		const agreementId = result.id?.trim()
		if (!agreementId) {
			throw new Error("Adobe Sign createAgreement did not return an id")
		}
		this.log.log(`Adobe Sign agreement created …${agreementId.slice(-12)}`)
		return { agreementId }
	}

	/**
	 * Replace draft participants before authoring / send.
	 *
	 * SPIKE RESULT (2026-08-21, sandbox api.sg1.adobesign.com): blanket
	 * `PUT /agreements/{id}/members` returns 404 — the real resource is
	 * per-participant-set: `PUT /agreements/{id}/members/participantSets/{id}`.
	 * That path is reachable but every body shape tried (status at top level,
	 * status inside memberInfos, matching the GET response shape) was rejected
	 * with `MISSING_REQUIRED_PARAM: Valid ParticipantSet status is missing`,
	 * even though the exact same body worked in other Adobe Sign API examples.
	 * Unresolved after 4 attempts — needs Adobe's actual request schema (dev
	 * support / API reference), not guessable by trial. Until resolved, the
	 * safe path is to NOT support mid-draft signer edits for Adobe Sign and
	 * instead recreate the agreement from scratch when the signer roster
	 * changes before send — same fallback shape as
	 * recreateDraftDoconchainProjectForQuicksign. This method is left
	 * unimplemented (throws) rather than shipped silently broken.
	 */
	async updateDraftSigners(_args: {
		agreementId: string
		signers: AdobeSignAgreementSigner[]
		actingUserEmail: string
	}): Promise<never> {
		throw new Error(
			"AdobeSignService.updateDraftSigners is not implemented — the participant-set update " +
				"API request schema is unresolved (see spike notes above). Recreate the agreement " +
				"instead of editing signers on an existing draft."
		)
	}

	/**
	 * Embedded authoring view — ENP places signature/text/date fields.
	 * Adobe Sign equivalent of DocuSign's createSenderView.
	 *
	 * SPIKE RESULT (2026-08-21): confirmed working with a minimal body
	 * (`{ name: "AUTHORING" }`) — response is `agreementViewList[0].url`, not
	 * a top-level `url`. Adding a `returnUrl` field (guessed, matching
	 * DocuSign's shape) broke the call outright (400 VIEW_NOT_AVAILABLE).
	 *
	 * IMPORTANT architecture gap: unlike DocuSign's Sender/Recipient views,
	 * this endpoint has no return-URL / redirect mechanism at all — the
	 * popup-open + vendor-redirects-back + postMessage pattern reused across
	 * DocOnChain/DocuSign does NOT transfer to this call. Design (see proposal
	 * doc 4.3.1/4.4): the frontend detects the popup tab closing (already
	 * built as a fallback for the other providers, becomes primary here),
	 * then markPlotComplete calls sendAgreement() directly on confirm.
	 *
	 * CORRECTION (2026-08-21, verified against a real completed agreement):
	 * hasFormFieldData is NOT a reliable "did the ENP place fields" signal —
	 * checked a real signed agreement that had zero authored fields and it
	 * still shows hasFormFieldData: false even after successful completion
	 * (Adobe auto-supplies a default signature block when none is authored).
	 * Do not gate sendAgreement() on this flag; there is currently no known
	 * reliable server-side signal that distinguishes "ENP placed custom
	 * fields" from "ENP closed the tab without doing anything" — trust the
	 * manual confirm click instead, same as DocuSign's markPlotComplete does.
	 *
	 * Note: this is a genuinely different mechanism from the SIGN step below
	 * — createSigningUrl / postSignOption on createDraftAgreementFromPdf DOES
	 * support a real redirect (confirmed against a live completed signature),
	 * so only the AUTHORING view lacks one.
	 *
	 * CONFIRMED LIVE (2026-08-21, real meeting-document flow): calling this
	 * immediately after creating a fresh AUTHORING-state agreement (i.e. right
	 * after createDraftAgreementFromPdf/recreate) can return 400
	 * VIEW_NOT_AVAILABLE — same propagation-race family already confirmed for
	 * signingUrls' AGREEMENT_NOT_EXPOSED. Retries with the same backoff.
	 */
	async createEmbeddedAuthoringView(args: {
		agreementId: string
		actingUserEmail: string
	}): Promise<{ url: string }> {
		type ViewsResponse = {
			agreementViewList?: Array<{ url?: string; name?: string; embeddedCode?: string }>
		}

		const delaysMs = [0, 500, 1500, 3000, 5000]
		let lastError: unknown
		for (const delay of delaysMs) {
			if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
			try {
				const result = await this.requestJson<ViewsResponse>(
					`/agreements/${encodeURIComponent(args.agreementId)}/views`,
					{ method: "POST", body: { name: "AUTHORING" }, actingUserEmail: args.actingUserEmail }
				)
				const url = result.agreementViewList?.[0]?.url?.trim()
				if (!url) throw new Error("Adobe Sign agreement views (AUTHORING) did not return a URL")
				return { url }
			} catch (e) {
				lastError = e
				const msg = e instanceof Error ? e.message : String(e)
				if (!msg.includes("VIEW_NOT_AVAILABLE")) throw e instanceof Error ? e : new Error(msg)
				this.log.debug(
					`Adobe Sign AUTHORING view not available yet, retrying: agreement=…${args.agreementId.slice(-12)}`
				)
			}
		}
		throw lastError instanceof Error
			? lastError
			: new Error(
					`Adobe Sign AUTHORING view still not available for agreement …${args.agreementId.slice(-12)} after retries`
				)
	}

	/**
	 * Embedded signing URL for one participant. Adobe Sign equivalent of
	 * createRecipientView.
	 *
	 * SPIKE RESULT (2026-08-21): a just-sent agreement returned 400
	 * AGREEMENT_NOT_EXPOSED when this call was tried immediately after send.
	 * The real signing ceremony was still completed successfully — via
	 * Adobe's own emailed link — and postSignOption's redirect fired on that
	 * completion, so the redirect mechanism is proven independently of this
	 * gap.
	 *
	 * Per multiple Adobe community reports, this specific error is a known
	 * propagation race: the agreement hasn't finished propagating to Adobe's
	 * signing subsystem yet right after send, and the documented fix is
	 * retry-with-backoff rather than a different config/setup. NOT yet
	 * re-verified against a live send in this codebase (the second live spike
	 * needed to confirm it was intentionally skipped) — treat the retry below
	 * as high-confidence but unverified until exercised for real.
	 *
	 * CONFIRMED LIVE (2026-08-24, real meeting-document flow): calling this
	 * for the next signer immediately after the prior participant completes
	 * their signature can return 404 AGREEMENT_NOT_SIGNABLE — same
	 * propagation-race family as AGREEMENT_NOT_EXPOSED, just a different
	 * Adobe error code for "the next recipient's turn hasn't propagated yet."
	 * Retries with the same backoff.
	 */
	async createSigningUrl(args: {
		agreementId: string
		signerEmail: string
		actingUserEmail: string
	}): Promise<{ url: string }> {
		type SigningUrlsResponse = {
			signingUrlSetInfos: Array<{
				signingUrls: Array<{ email?: string; esignUrl?: string }>
			}>
		}

		const delaysMs = [0, 500, 1500, 3000, 5000, 8000]
		let lastError: unknown
		for (const delay of delaysMs) {
			if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
			try {
				const result = await this.requestJson<SigningUrlsResponse>(
					`/agreements/${encodeURIComponent(args.agreementId)}/signingUrls`,
					{ method: "GET", actingUserEmail: args.actingUserEmail }
				)
				const emailNorm = args.signerEmail.trim().toLowerCase()
				const match = result.signingUrlSetInfos
					.flatMap(set => set.signingUrls)
					.find(u => (u.email ?? "").trim().toLowerCase() === emailNorm)

				if (!match?.esignUrl) {
					throw new Error(
						`No Adobe Sign signing URL found for ${args.signerEmail}. Re-plot and confirm all parties are on the agreement.`
					)
				}
				return { url: appendSigningUrlParams(match.esignUrl) }
			} catch (e) {
				lastError = e
				const msg = e instanceof Error ? e.message : String(e)
				// AGREEMENT_NOT_EXPOSED / AGREEMENT_NOT_SIGNABLE: recipient-turn propagation
				// race. THROTTLING_*: Adobe-side rate limit telling us to back off — also
				// transient, standard handling is retry-with-backoff, not a hard failure.
				const isRetryable =
					msg.includes("AGREEMENT_NOT_EXPOSED") ||
					msg.includes("AGREEMENT_NOT_SIGNABLE") ||
					msg.includes("THROTTLING_")
				if (!isRetryable) throw e instanceof Error ? e : new Error(msg)
				this.log.debug(
					`Adobe Sign signingUrls not ready yet, retrying: agreement=…${args.agreementId.slice(-12)}`
				)
			}
		}
		throw lastError instanceof Error
			? lastError
			: new Error(
					`Adobe Sign signingUrls still not exposed for agreement …${args.agreementId.slice(-12)} after retries`
				)
	}

	/** Draft → sent. Mirrors DocuSign's sendEnvelope. */
	async sendAgreement(args: { agreementId: string; actingUserEmail: string }): Promise<void> {
		await this.requestJson(`/agreements/${encodeURIComponent(args.agreementId)}/state`, {
			method: "PUT",
			body: { state: "IN_PROCESS" },
			actingUserEmail: args.actingUserEmail,
		})
	}

	/**
	 * Concurrent callers for the same agreement (UI polling, webhook sync, plot/confirm flows)
	 * share one in-flight fetch instead of each firing their own two GETs — duplicate parallel
	 * reads are what trigger Adobe's THROTTLING_TOO_FREQUENT_POLLING. Only calls already in
	 * flight are joined; nothing is cached, so a status change right after send is never missed.
	 */
	private readonly statusInFlight = new Map<string, Promise<AdobeSignAgreementStatus>>()

	getAgreementStatus(args: {
		agreementId: string
		actingUserEmail: string
	}): Promise<AdobeSignAgreementStatus> {
		const key = `${args.agreementId}|${args.actingUserEmail.trim().toLowerCase()}`
		const existing = this.statusInFlight.get(key)
		if (existing) return existing
		const pending = this.fetchAgreementStatus(args).finally(() => {
			this.statusInFlight.delete(key)
		})
		this.statusInFlight.set(key, pending)
		return pending
	}

	private async fetchAgreementStatus(args: {
		agreementId: string
		actingUserEmail: string
	}): Promise<AdobeSignAgreementStatus> {
		type AgreementResponse = { status?: string; hasFormFieldData?: boolean }
		type MembersResponse = {
			participantSets: Array<{
				/**
				 * The reliable per-signer completion signal (goes "ACTIVE" → "COMPLETED"),
				 * confirmed live 2026-08-21 on a real completed signature. Do NOT use
				 * memberInfos[].status instead — that field is a delivery-lifecycle status
				 * (stays "ACTIVE" even after the signer finishes) and looks similar but is
				 * a different, misleading field. First tried and wrongly relied on that one.
				 */
				status?: string
				memberInfos: Array<{ email?: string; fullName?: string }>
			}>
		}

		const [agreement, members] = await Promise.all([
			this.requestJson<AgreementResponse>(`/agreements/${encodeURIComponent(args.agreementId)}`, {
				method: "GET",
				actingUserEmail: args.actingUserEmail,
			}),
			this.requestJson<MembersResponse>(`/agreements/${encodeURIComponent(args.agreementId)}/members`, {
				method: "GET",
				actingUserEmail: args.actingUserEmail,
			}),
		])

		const participants = members.participantSets.flatMap(set =>
			set.memberInfos.map(m => ({
				email: (m.email ?? "").trim().toLowerCase(),
				name: m.fullName?.trim() || null,
				status: (set.status ?? "").trim().toLowerCase(),
			}))
		)

		return {
			status: (agreement.status ?? "").trim().toLowerCase(),
			participants,
			hasFormFieldData: agreement.hasFormFieldData === true,
		}
	}

	/** Final combined signed PDF. Mirrors DocuSign's downloadCombinedPdf. */
	async downloadCombinedDocument(args: { agreementId: string; actingUserEmail: string }): Promise<Buffer> {
		const res = await this.request(`/agreements/${encodeURIComponent(args.agreementId)}/combinedDocument`, {
			method: "GET",
			actingUserEmail: args.actingUserEmail,
		})
		if (!res.ok) {
			const body = await res.json().catch(() => null)
			throw new Error(formatAdobeSignApiError(res.status, body, "Adobe Sign combinedDocument download failed"))
		}
		const arrayBuffer = await res.arrayBuffer()
		return Buffer.from(arrayBuffer)
	}
}
