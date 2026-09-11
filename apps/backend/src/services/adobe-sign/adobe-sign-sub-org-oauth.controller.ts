import { randomUUID } from "node:crypto"

import { Controller, Get, Query, Req, Res, UseGuards } from "@nestjs/common"
import type { Request, Response } from "express"

import { publicAppUrl } from "@/config/env.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { persistAdobeSignSubOrgRefreshToken, resolveAdobeSignCredentialsForSubOrg } from "./lib/resolve-adobe-sign-credentials"

const OAUTH_SCOPE =
	"agreement_write:account agreement_send:account agreement_read:account " +
	"user_read:account user_write:account account_read:account"
const STATE_TTL_MS = 10 * 60 * 1000

type PendingState = { subOrgId: string; actorUserId: string | null; expiresAt: number }
const PENDING_STATES = new Map<string, PendingState>()

function issueState(subOrgId: string, actorUserId: string | null): string {
	const state = randomUUID()
	PENDING_STATES.set(state, { subOrgId, actorUserId, expiresAt: Date.now() + STATE_TTL_MS })
	for (const [key, entry] of PENDING_STATES) {
		if (entry.expiresAt < Date.now()) PENDING_STATES.delete(key)
	}
	return state
}

function consumeState(state: string | undefined): PendingState | null {
	if (!state) return null
	const entry = PENDING_STATES.get(state)
	PENDING_STATES.delete(state)
	if (!entry || entry.expiresAt < Date.now()) return null
	return entry
}

function callbackRedirectUri(): string {
	return `${publicAppUrl()}/api/v1/adobe-sign/sub-org-oauth/callback`
}

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, ch =>
		ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
	)
}

function oauthHost(apiBaseUrl: string): string {
	return apiBaseUrl.replace(/\/$/, "").replace(/^https:\/\/api\./, "https://secure.")
}

/**
 * Per-sub-org counterpart of AdobeSignOAuthController: the firm's admin has already
 * entered their Adobe OAuth app's client id/secret/API base URL via the admin UI
 * (saveAdobeSignSubOrgCredentials); this flow exchanges that for a refresh token
 * and PERSISTS it straight to that sub-org's DB row, instead of just displaying it
 * for someone to copy into .env.
 *
 * Uses the plain persistAdobeSignSubOrgRefreshToken()/resolveAdobeSignCredentialsForSubOrg()
 * functions rather than injecting AdminService — AdminModule already imports
 * (transitively, via DoconchainInviteModule -> DoconchainModule) AdobeSignModule, so
 * AdobeSignModule importing AdminModule back would create a circular module dependency.
 */
@Controller({ path: "adobe-sign/sub-org-oauth", version: "1" })
export class AdobeSignSubOrgOAuthController {
	@Get("authorize")
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async authorize(
		@Query("subOrgId") subOrgId: string | undefined,
		@Req() req: Request,
		@Res() res: Response
	) {
		const id = subOrgId?.trim()
		if (!id) {
			res.status(400).send("Pass ?subOrgId=<id>.")
			return
		}
		const creds = await resolveAdobeSignCredentialsForSubOrg(id)
		if (!creds) {
			res
				.status(400)
				.send(
					"This sub-org has no Adobe Sign client id/secret saved yet — save those first, then connect."
				)
			return
		}
		const params = new URLSearchParams({
			redirect_uri: callbackRedirectUri(),
			response_type: "code",
			client_id: creds.oauthClientId,
			scope: OAUTH_SCOPE,
			state: issueState(id, req.qlegalSessionContext?.userId ?? null),
		})
		res.redirect(`${oauthHost(creds.apiBaseUrl)}/public/oauth/v2?${params.toString()}`)
	}

	@Get("callback")
	async callback(
		@Query("code") code: string | undefined,
		@Query("state") state: string | undefined,
		@Res() res: Response
	) {
		const pending = consumeState(state)
		if (!pending) {
			res.status(400).send("Invalid or expired OAuth state. Restart the connect flow.")
			return
		}
		if (!code) {
			res.status(400).send("Adobe did not return an authorization code.")
			return
		}

		const creds = await resolveAdobeSignCredentialsForSubOrg(pending.subOrgId)
		if (!creds) {
			res.status(400).send("This sub-org's Adobe Sign client id/secret is no longer saved.")
			return
		}

		try {
			const body = new URLSearchParams({
				grant_type: "authorization_code",
				code,
				client_id: creds.oauthClientId,
				client_secret: creds.oauthClientSecret,
				redirect_uri: callbackRedirectUri(),
			})
			const tokenRes = await fetch(`${oauthHost(creds.apiBaseUrl)}/oauth/v2/token`, {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body,
			})
			const parsed = (await tokenRes.json().catch(() => null)) as
				| { access_token?: string; refresh_token?: string }
				| null
			if (!tokenRes.ok || !parsed?.refresh_token) {
				throw new Error(`HTTP ${tokenRes.status} ${JSON.stringify(parsed)}`)
			}

			await persistAdobeSignSubOrgRefreshToken(pending.subOrgId, parsed.refresh_token, {
				actorUserId: pending.actorUserId,
			})

			res.type("html").send(`
				<html><body style="font-family: monospace; padding: 2rem;">
					<h2>Adobe Sign connected</h2>
					<p>This sub-org's Adobe Sign account is now connected — no further setup needed.</p>
					<p>You can close this window.</p>
				</body></html>
			`)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			res.status(502).send(`Adobe Sign OAuth exchange failed: ${escapeHtml(msg.slice(0, 500))}`)
		}
	}
}
