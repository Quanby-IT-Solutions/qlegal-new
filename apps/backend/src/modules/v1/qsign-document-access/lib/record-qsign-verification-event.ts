import { Logger } from "@nestjs/common"
import type { Request } from "express"

import { qsignVerificationEvents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { documentAccessRequestFacts } from "./document-access-request"
import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"
import { summarizeUserAgent } from "./user-agent-summary"

export type QsignVerificationEvent = (typeof qsignVerificationEvents.$inferInsert)["event"]
export type QsignVerificationChannel = (typeof qsignVerificationEvents.$inferInsert)["channel"]

const log = new Logger("QsignVerificationAudit")

const MAX_SCANNED_CODE = 64

/**
 * Appends one step to the public verification trail: who (IP, device, browser), where
 * (edge geolocation headers) and what (scan verified / not found) under a session id.
 * Best-effort like the access log: a write failure is logged and swallowed so it never
 * turns a verification into an error for the person holding the document.
 */
export async function recordQsignVerificationEvent(input: {
	sessionId: string
	access: Pick<QsignDocumentAccessRow, "id"> | null
	scannedCode: string
	event: QsignVerificationEvent
	channel: QsignVerificationChannel
	req: Request | null | undefined
	now?: Date
}): Promise<void> {
	try {
		const facts = documentAccessRequestFacts(input.req)
		const agent = summarizeUserAgent(facts.userAgent)
		await db.insert(qsignVerificationEvents).values({
			sessionId: input.sessionId,
			accessId: input.access?.id ?? null,
			scannedCode: input.scannedCode.slice(0, MAX_SCANNED_CODE),
			event: input.event,
			channel: input.channel,
			actorUserId: input.req?.qlegalSessionContext?.userId ?? null,
			ipAddress: facts.ipAddress,
			userAgent: facts.userAgent,
			deviceType: agent.deviceType,
			browser: agent.browser,
			os: agent.os,
			country: facts.country,
			region: facts.region,
			city: facts.city,
			createdAt: input.now ?? new Date(),
		})
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		log.warn(
			`Could not record ${input.event} (${input.channel}) for verification session ${input.sessionId}: ${detail.slice(0, 200)}`
		)
	}
}
