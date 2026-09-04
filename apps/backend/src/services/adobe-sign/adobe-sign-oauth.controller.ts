import { randomUUID } from "node:crypto"

import { Controller, Get, Query, Res, UseGuards } from "@nestjs/common"
import type { Response } from "express"

import { publicAppUrl } from "@/config/env.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"

// ":account" modifier = act on behalf of any user in the account, matching the
// checkboxes enabled on the Adobe Sign OAuth application (agreement_* for the
// signing flow, user_* so OAuth may succeed at POST /users where the static
// Integration Key was PERMISSION_DENIED, account_read for basic account info).
const OAUTH_SCOPE =
	"agreement_write:account agreement_send:account agreement_read:account " +
	"user_read:account user_write:account account_read:account"
/** Single-use, short-lived — proves the callback round-trips the /authorize call, not a QLegal session. */
const PENDING_STATES = new Map<string, number>()
const STATE_TTL_MS = 10 * 60 * 1000

function issueState(): string {
	const state = randomUUID()
	PENDING_STATES.set(state, Date.now() + STATE_TTL_MS)
	for (const [key, expiresAt] of PENDING_STATES) {
		if (expiresAt < Date.now()) PENDING_STATES.delete(key)
	}
	return state
}

function consumeState(state: string | undefined): boolean {
	if (!state) return false
	const expiresAt = PENDING_STATES.get(state)
	PENDING_STATES.delete(state)
	return Boolean(expiresAt && expiresAt >= Date.now())
}

function callbackRedirectUri(): string {
	return `${publicAppUrl()}/api/v1/adobe-sign/oauth/callback`
}

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, ch =>
		ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
	)
}

/**
 * One-time setup flow to mint the Adobe Sign OAuth refresh token (Adobe's
 * recommended auth path over the static Integration Key — see
 * AdobeSignAuthService). Admin visits /authorize once, approves in Adobe's
 * consent screen, lands back on /callback which shows the refresh token to
 * copy into ADOBE_SIGN_OAUTH_REFRESH_TOKEN.
 *
 * /authorize requires a super_admin session (starting the flow is a
 * deliberate admin action). /callback cannot rely on that session surviving
 * the external redirect through Adobe, so it's gated by the one-time `state`
 * nonce minted at /authorize instead.
 */
@Controller({ path: "adobe-sign/oauth", version: "1" })
export class AdobeSignOAuthController {
	constructor(private readonly auth: AdobeSignAuthService) {}

	@Get("authorize")
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	authorize(@Res() res: Response) {
		if (!this.auth.isOAuthAppConfigured()) {
			res
				.status(400)
				.send(
					"Adobe Sign OAuth app is not configured — set ADOBE_SIGN_OAUTH_CLIENT_ID, " +
						"ADOBE_SIGN_OAUTH_CLIENT_SECRET, and ADOBE_SIGN_API_BASE_URL first."
				)
			return
		}
		const url = this.auth.buildAuthorizeUrl({
			redirectUri: callbackRedirectUri(),
			scope: OAUTH_SCOPE,
			state: issueState(),
		})
		res.redirect(url)
	}

	@Get("callback")
	async callback(@Query("code") code: string | undefined, @Query("state") state: string | undefined, @Res() res: Response) {
		if (!consumeState(state)) {
			res.status(400).send("Invalid or expired OAuth state. Restart the flow from /oauth/authorize.")
			return
		}
		if (!code) {
			res.status(400).send("Adobe did not return an authorization code.")
			return
		}

		try {
			const tokens = await this.auth.exchangeAuthorizationCode({
				code,
				redirectUri: callbackRedirectUri(),
			})
			res.type("html").send(`
				<html><body style="font-family: monospace; padding: 2rem;">
					<h2>Adobe Sign OAuth connected</h2>
					<p>Add this to the backend env and restart:</p>
					<pre style="background:#eee;padding:1rem;white-space:pre-wrap;word-break:break-all;">ADOBE_SIGN_OAUTH_REFRESH_TOKEN="${escapeHtml(tokens.refresh_token ?? "")}"</pre>
					<p>This process is already using it in memory, so signing keeps working right now —
					but set the env var too, or a restart before then falls back to the Integration Key.</p>
				</body></html>
			`)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			res.status(502).send(`Adobe Sign OAuth exchange failed: ${escapeHtml(msg.slice(0, 500))}`)
		}
	}

	/**
	 * One-off diagnostic: does `user_write:account` (OAuth) succeed at
	 * POST /users where the static Integration Key returned
	 * 403 PERMISSION_DENIED? Creates a REAL user in the live Adobe Sign
	 * account if it works — only call this with an email you control and
	 * intend to keep (Adobe likely emails an activation link to it).
	 * Remove this route once the answer is confirmed either way.
	 */
	@Get("test-create-user")
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async testCreateUser(
		@Query("email") email: string | undefined,
		@Query("firstName") firstName: string | undefined,
		@Query("lastName") lastName: string | undefined,
		@Res() res: Response
	) {
		if (!email?.trim()) {
			res.status(400).json({ error: "Pass ?email=you@example.com (add &firstName=&lastName= optionally)." })
			return
		}
		try {
			const headers = await this.auth.authHeaders({ "Content-Type": "application/json" })
			const createRes = await fetch(`${this.auth.baseUrl}/api/rest/v6/users`, {
				method: "POST",
				headers,
				body: JSON.stringify({
					email: email.trim(),
					firstName: firstName?.trim() || "Test",
					lastName: lastName?.trim() || "ENP",
				}),
			})
			const body = await createRes.json().catch(() => null)
			res.status(createRes.ok ? 200 : createRes.status).json({
				usingOAuth: this.auth.isUsingOAuth(),
				ok: createRes.ok,
				status: createRes.status,
				body,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			res.status(502).json({ usingOAuth: this.auth.isUsingOAuth(), ok: false, error: msg.slice(0, 500) })
		}
	}

	/**
	 * Exercises the full auth chain for real — refreshes an OAuth access token
	 * (or falls back to the Integration Key) and makes one live, read-only
	 * Adobe call (GET /users) — so "is this actually working" has a real
	 * answer instead of just checking that env vars are present.
	 */
	@Get("status")
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async status(@Res() res: Response) {
		const usingOAuth = this.auth.isUsingOAuth()
		try {
			const headers = await this.auth.authHeaders()
			const usersRes = await fetch(`${this.auth.baseUrl}/api/rest/v6/users`, { headers })
			const body = await usersRes.json().catch(() => null)
			if (!usersRes.ok) {
				res.status(502).json({ usingOAuth, ok: false, status: usersRes.status, body })
				return
			}
			const users = (body as { userInfoList?: Array<{ email?: string; isAccountAdmin?: boolean }> })
				.userInfoList
			res.json({
				usingOAuth,
				ok: true,
				accountUserCount: users?.length ?? 0,
				accountEmails: users?.map(u => u.email) ?? [],
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			res.status(502).json({ usingOAuth, ok: false, error: msg.slice(0, 500) })
		}
	}
}
