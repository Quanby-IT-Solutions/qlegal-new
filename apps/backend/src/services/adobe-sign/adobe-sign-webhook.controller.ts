import { Controller, Get, Headers, HttpCode, Logger, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { env } from "@/config/env.config"
import { MeetingSignersService } from "@/modules/v1/sessions/meeting-signers.service"

/**
 * Receives Adobe Sign's status-change notifications so we can react the
 * moment Adobe's side is actually ready instead of guessing with the
 * retry-with-backoff loops elsewhere in AdobeSignService (AGREEMENT_NOT_EXPOSED /
 * AGREEMENT_NOT_SIGNABLE / THROTTLING_* races). This does not replace those
 * retries — they stay as the fallback if a webhook delivery is ever missed —
 * it just lets us catch up sooner when a webhook does arrive.
 *
 * Protocol (Adobe Sign REST v6, confirmed against real docs — no sample
 * payload was available to verify the POST body shape live, only the
 * verification handshake and the request header contract):
 *   - GET verification (sent once, when `POST /webhooks` registers this URL):
 *     carries `X-AdobeSign-ClientId`. Must respond 2xx and echo that same
 *     client id back, either as the same response header or as JSON body key
 *     `xAdobeSignClientId` — otherwise Adobe never activates the subscription.
 *   - POST event notifications: carry the same `X-AdobeSign-ClientId` header.
 *     That header is the only authenticity signal Adobe Sign webhooks offer
 *     (no HMAC payload signature) — checked against our own OAuth client id.
 *
 * Registering the actual subscription (`POST /webhooks`) is a separate,
 * deliberate step — do that only after confirming this endpoint responds
 * correctly to a real verification request; a webhook pointed at a broken
 * endpoint gets flagged/disabled by Adobe after repeated delivery failures.
 */
@Controller({ path: "adobe-sign/webhook", version: "1" })
@AllowAnonymous()
export class AdobeSignWebhookController {
	private readonly log = new Logger(AdobeSignWebhookController.name)

	constructor(private readonly meetingSigners: MeetingSignersService) {}

	private expectedClientId(): string | undefined {
		return env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim() || undefined
	}

	/** Adobe's one-time ownership check when a webhook is created via POST /webhooks. */
	@Get()
	verify(@Headers("x-adobesign-clientid") clientId: string | undefined, @Res() res: Response) {
		const expected = this.expectedClientId()
		if (expected && clientId !== expected) {
			this.log.warn(
				`Adobe Sign webhook verification with unexpected client id (got ${clientId ? "a" : "no"} header)`
			)
		}
		// Echo back whatever was sent, in both places Adobe accepts — that's the
		// protocol regardless of whether it matches our own client id; POST events
		// below are what we actually trust before acting on anything.
		if (clientId) res.set("x-adobesign-clientid", clientId)
		res.status(200).json({ xAdobeSignClientId: clientId ?? "" })
	}

	@Post()
	@HttpCode(200)
	async receive(
		@Headers("x-adobesign-clientid") clientId: string | undefined,
		@Req() req: Request
	): Promise<{ received: boolean }> {
		const expected = this.expectedClientId()
		if (!expected || clientId !== expected) {
			this.log.warn("Adobe Sign webhook POST with missing/mismatched client id — ignoring payload")
			// Still 200 — Adobe treats non-2xx as a delivery failure and will retry/eventually
			// disable the webhook. We just decline to act on an unauthenticated payload.
			return { received: true }
		}

		const body = req.body as Record<string, unknown> | undefined
		const agreementId = this.extractAgreementId(body)
		if (!agreementId) {
			this.log.warn(`Adobe Sign webhook received with no extractable agreement id: ${JSON.stringify(body).slice(0, 500)}`)
			return { received: true }
		}

		try {
			const handled = await this.meetingSigners.refreshAdobeSignAgreement(agreementId)
			this.log.log(
				`Adobe Sign webhook agreement=…${agreementId.slice(-12)} ${handled ? "synced" : "not a meeting-linked document (skipped)"}`
			)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Adobe Sign webhook sync failed agreement=…${agreementId.slice(-12)}: ${msg.slice(0, 200)}`)
		}

		return { received: true }
	}

	/**
	 * Real payload shape wasn't available to verify live — Adobe's own docs didn't
	 * expose a sample body. Checks the plausible field paths defensively; logs the
	 * raw body above when none match so the real shape can be read off a live event
	 * and this can be tightened once observed.
	 */
	private extractAgreementId(body: Record<string, unknown> | undefined): string | undefined {
		if (!body) return undefined
		const direct = body["agreementId"]
		if (typeof direct === "string" && direct.trim()) return direct.trim()

		const agreement = body["agreement"] as Record<string, unknown> | undefined
		const nested = agreement?.["id"]
		if (typeof nested === "string" && nested.trim()) return nested.trim()

		const event = body["event"] as Record<string, unknown> | undefined
		const eventAgreement = event?.["agreement"] as Record<string, unknown> | undefined
		const eventNested = eventAgreement?.["id"]
		if (typeof eventNested === "string" && eventNested.trim()) return eventNested.trim()

		return undefined
	}
}
