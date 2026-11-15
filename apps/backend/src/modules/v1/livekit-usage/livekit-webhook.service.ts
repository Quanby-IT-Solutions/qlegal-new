import { Injectable, Logger, UnauthorizedException } from "@nestjs/common"
import { WebhookReceiver, type WebhookEvent } from "livekit-server-sdk"

import { env } from "@/config/env.config"

import { LivekitUsageService } from "./livekit-usage.service"

@Injectable()
export class LivekitWebhookService {
	private readonly log = new Logger(LivekitWebhookService.name)
	private receiver: WebhookReceiver | null = null

	constructor(private readonly usage: LivekitUsageService) {}

	async handleRawWebhook(headers: Record<string, unknown>, rawBody: Buffer): Promise<void> {
		const apiKey = env.LIVEKIT_API_KEY?.trim()
		const apiSecret = env.LIVEKIT_API_SECRET?.trim()
		if (!apiKey || !apiSecret) {
			this.log.warn("LiveKit webhook received but LIVEKIT_API_KEY/SECRET are not configured")
			return
		}

		if (!this.receiver) {
			this.receiver = new WebhookReceiver(apiKey, apiSecret)
		}

		const authHeader =
			(typeof headers.authorization === "string" && headers.authorization) ||
			(typeof headers.Authorization === "string" && headers.Authorization) ||
			undefined

		const body = rawBody.toString("utf8")
		let event: WebhookEvent
		try {
			event = await this.receiver.receive(body, authHeader)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			// 401, not 500: a bad or missing signature is a sender/config problem (wrong API key
			// selected for the LiveKit webhook), and logging it makes the mismatch visible.
			this.log.warn(`LiveKit webhook rejected: signature verification failed (${msg})`)
			throw new UnauthorizedException("Invalid LiveKit webhook signature")
		}

		await this.usage.handleWebhookEvent(event)
	}
}
