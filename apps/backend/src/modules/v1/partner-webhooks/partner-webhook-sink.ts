/** DI token so `EventsService` can forward user events without importing DB/env-bound code. */
export const PARTNER_WEBHOOK_SINK = Symbol("PARTNER_WEBHOOK_SINK")

export interface PartnerWebhookSink {
	enqueueUserEvent(userId: string, socketEvent: string, data: unknown): void
}
