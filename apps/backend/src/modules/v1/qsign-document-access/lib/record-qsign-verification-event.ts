import { Logger } from "@nestjs/common"
import type { Request } from "express"

import { qsignVerificationEvents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { documentAccessRequestFacts } from "./document-access-request"
import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"
import { summarizeUserAgent } from "./user-agent-summary"

export type QsignVerificationEvent = (typeof qsignVerificationEvents.$inferInsert)["event"]
export type QsignVerificationChannel = (typeof qsignVerificationEvents.$inferInsert)["channel"]
export type QsignVerifierType = NonNullable<
	(typeof qsignVerificationEvents.$inferInsert)["verifierType"]
>

/** Who asked for a Tier 2 email code, as they declared it on the form. */
export type QsignVerifierIdentity = {
	type: QsignVerifierType
	name: string
	email: string
}

const log = new Logger("QsignVerificationAudit")

const MAX_SCANNED_CODE = 64

/**
 * Appends one step to the public verification trail: who (IP, device, browser), where
 * (edge geolocation headers) and what (scan verified / not found, or a Tier 2 email-code
 * step with the verifier's declared identity) under a session id.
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
	/** Tier 2 steps: the verifier's declared type, name and email. */
	verifier?: QsignVerifierIdentity | null
	/** Event detail, e.g. the code request id or attempts left. */
	metadata?: Record<string, unknown> | null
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
			verifierType: input.verifier?.type ?? null,
			verifierName: input.verifier?.name ?? null,
			verifierEmail: input.verifier?.email ?? null,
			metadata: input.metadata ?? null,
			createdAt: input.now ?? new Date(),
		})
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		log.warn(
			`Could not record ${input.event} (${input.channel}) for verification session ${input.sessionId}: ${detail.slice(0, 200)}`
		)
	}
}
