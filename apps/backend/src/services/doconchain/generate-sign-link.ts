import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"
import {
	DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE,
	isDoconchainEnvelopeDeclined,
	isDoconchainProjectDeclined,
	isDoconchainProjectStillDraft,
} from "./doconchain-project-details"

/**
 * Plot workspace URLs (`user_type=ENTERPRISE_API` + `rm=true`) must never be
 * opened as a principal/witness signing link.
 */
export function isDoconchainPlotWorkspaceLink(link: string): boolean {
	try {
		const url = new URL(link.trim())
		return (
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			url.searchParams.get("rm") === "true"
		)
	} catch {
		return false
	}
}

/**
 * Guest signing URLs need `api=true` so DocOnChain opens the signer workspace
 * instead of the login/editor shell.
 *
 * Do **not** apply plot-link params (`user_type=ENTERPRISE_API`, `rm=true`).
 * Those put principals into the ENP enterprise workspace and can trigger
 * DocOnChain "platform updates / LOGIN" modals during live signing.
 *
 * Also do not strip or rewrite other query params — mutating sign links can
 * leave added signers stuck on "SIGNING IN PROGRESS…".
 */
export function normalizeDoconchainSignLink(link: string): string {
	const url = new URL(link.trim())

	// **DocOnChain hands back `http://link.doconchain.com/…` and Android refuses it.**
	// The app denies cleartext for every destination (SEC-01), so the WebView fails with
	// ERR_CLEARTEXT_NOT_PERMITTED before the request leaves the device — it never sees the
	// 301 to https that the host itself serves. Upgrading here is the same hop the host
	// would have made, taken one step earlier, and it is strictly more secure than the URL
	// as given. Browsers followed the redirect, so this only ever surfaced on the phone.
	if (url.protocol === "http:") {
		url.protocol = "https:"
	}

	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	url.searchParams.set("api", "true")
	url.searchParams.delete("user_type")
	url.searchParams.delete("rm")
	return url.toString()
}

function isDoconchainUnauthorizedError(message: string): boolean {
	return message.includes("401") || message.toLowerCase().includes("unauthorized")
}

/** DocOnChain `/link/generate` while the project is still draft / not yet sent. */
export function isDoconchainSignLinkNotYetAvailableError(message: string): boolean {
	return /not yet available for signing/i.test(message)
}

export const DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE =
	"DocOnChain is not ready for signing yet. In the plot window, place fields and click Send, then confirm plotting and try Sign again."

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

async function mintSignLinkWithRetry(
	dc: DoconchainAdapterService,
	args: { token: string; projectUuid: string; email: string }
): Promise<string> {
	const maxAttempts = 3
	let lastError: unknown
	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		try {
			return await dc.getSignLink({
				token: args.token,
				projectUuid: args.projectUuid,
				email: args.email,
			})
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (!isDoconchainSignLinkNotYetAvailableError(msg) || attempt >= maxAttempts - 1) {
				throw e instanceof Error ? e : new Error(String(e))
			}
			await sleep(800 * (attempt + 1))
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/**
 * Ensure DocOnChain has left draft before we treat plotting as complete / mint sign links.
 * Retries briefly so a just-clicked Send can propagate.
 * If project details cannot be loaded, returns without throwing (sign-link retries cover races).
 */
export async function assertDoconchainProjectReadyForSigning(
	dc: DoconchainAdapterService,
	args: { ownerEmail: string; projectUuid: string }
): Promise<void> {
	const ownerEmail = args.ownerEmail.trim()
	if (!ownerEmail) {
		throw new Error("ENP email is required to check DocOnChain signing readiness")
	}

	const maxAttempts = 6
	let lastStatus: string | null = null
	let sawDetails = false

	if (typeof dc.getProjectDetails !== "function") {
		return
	}

	// Reuse one ENP JWT for the whole poll — reminting via /generate/token revokes
	// the previous token and kills open DocOnChain plot/sign browser sessions.
	let token = await dc.getAccessToken(ownerEmail, {
		allowOrgFallback: false,
		preferGenerated: true,
	})

	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		try {
			const details = await dc.getProjectDetails({
				token,
				projectUuid: args.projectUuid,
				bypassCache: true,
			})
			if (!details) {
				if (attempt < maxAttempts - 1) await sleep(700 * (attempt + 1))
				continue
			}
			sawDetails = true
			lastStatus = details.projectStatus ?? null
			if (isDoconchainEnvelopeDeclined(details)) {
				throw new Error(DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE)
			}
			if (!isDoconchainProjectStillDraft(lastStatus)) {
				return
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("declined this document")) {
				throw e instanceof Error ? e : new Error(msg)
			}
			if (isDoconchainUnauthorizedError(msg) && attempt < maxAttempts - 1) {
				await dc.clearTokenCacheForEmail(ownerEmail)
				token = await dc.getAccessToken(ownerEmail, {
					allowOrgFallback: false,
					preferGenerated: true,
				})
			}
			if (attempt < maxAttempts - 1) await sleep(700 * (attempt + 1))
			continue
		}
		if (attempt < maxAttempts - 1) {
			await sleep(700 * (attempt + 1))
		}
	}

	if (!sawDetails) {
		return
	}

	if (isDoconchainProjectDeclined(lastStatus)) {
		throw new Error(DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE)
	}

	throw new Error(
		`Signature fields are still a draft in DocOnChain${lastStatus ? ` (status=${lastStatus})` : ""}. Open Plot Signature Fields, click Send, then confirm plotting before signing.`
	)
}

export async function generateDoconchainSignLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		signerEmail: string
		projectOwnerEmail: string
		/** When true (default), verify the project left draft before minting. */
		assertReady?: boolean
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	const signerEmail = args.signerEmail.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()

	if (args.assertReady !== false) {
		try {
			await assertDoconchainProjectReadyForSigning(dc, {
				ownerEmail,
				projectUuid: args.projectUuid,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (/still a draft|click Send|declined this document/i.test(msg)) {
				throw e instanceof Error ? e : new Error(String(e))
			}
			// If details lookup fails, still try minting — getSignLink retries cover races.
		}
	}

	const tokenCandidates = [ownerEmail, orgEmail].filter(
		(email, index, all): email is string => Boolean(email) && all.indexOf(email) === index
	)
	if (!tokenCandidates.length) {
		throw new Error("ENP or organization email is required to mint DocOnChain sign links")
	}

	let lastError: unknown
	for (const tokenEmail of tokenCandidates) {
		try {
			// Prefer the in-process cached JWT for this email. DocOnChain revokes prior
			// api_tokens when /generate/token is called again for the same user/client.
			const token = await dc.getAccessToken(tokenEmail, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			const link = await mintSignLinkWithRetry(dc, {
				token,
				projectUuid: args.projectUuid,
				email: signerEmail,
			})
			if (isDoconchainPlotWorkspaceLink(link)) {
				throw new Error(
					"DocOnChain returned a plot workspace URL instead of a signer link. Confirm plotting with Send, then try Sign Document again."
				)
			}
			return normalizeDoconchainSignLink(link)
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (isDoconchainUnauthorizedError(msg)) {
				// Only remint after a real 401 — never clear the cache on the happy path.
				await dc.clearTokenCacheForEmail(tokenEmail)
				continue
			}
			if (isDoconchainSignLinkNotYetAvailableError(msg)) {
				throw new Error(DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE)
			}
			throw e instanceof Error ? e : new Error(String(e))
		}
	}

	const staticToken = env.DOCONCHAIN_API_TOKEN?.trim()
	const forceGenerated = env.DOCONCHAIN_FORCE_GENERATED_TOKEN === "true"
	if (staticToken && !forceGenerated) {
		try {
			const link = await mintSignLinkWithRetry(dc, {
				token: staticToken,
				projectUuid: args.projectUuid,
				email: signerEmail,
			})
			if (isDoconchainPlotWorkspaceLink(link)) {
				throw new Error(
					"DocOnChain returned a plot workspace URL instead of a signer link. Confirm plotting with Send, then try Sign Document again."
				)
			}
			return normalizeDoconchainSignLink(link)
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (isDoconchainSignLinkNotYetAvailableError(msg)) {
				throw new Error(DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE)
			}
		}
	}

	const finalMsg = lastError instanceof Error ? lastError.message : String(lastError)
	if (isDoconchainSignLinkNotYetAvailableError(finalMsg)) {
		throw new Error(DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE)
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}
