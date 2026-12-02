import { Logger } from "@nestjs/common"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { Request } from "express"

import { qsignDocumentAccessEvents, quicksignSigners, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { documentAccessRequestFacts } from "./document-access-request"
import {
	findQsignDocumentAccessForProject,
	projectIdsForQsignDocumentAccess,
	type QsignDocumentAccessRow,
} from "./qsign-document-access.lookup"

export type QsignDocumentAccessEvent = (typeof qsignDocumentAccessEvents.$inferInsert)["event"]
export type QsignDocumentAccessChannel = (typeof qsignDocumentAccessEvents.$inferInsert)["channel"]

const log = new Logger("QsignDocumentAccessAudit")

type Actor = {
	actorKind: "user" | "guest"
	actorUserId: string | null
	actorRole: string
	actorName: string | null
	actorEmail: string | null
}

/**
 * The actor's role on THIS document when they have one (the ENP, or a signer matched by
 * email), otherwise their app role. Anyone without a session is a guest.
 */
async function resolveActor(
	access: QsignDocumentAccessRow,
	userId: string | null,
	appRole: string | null
): Promise<Actor> {
	if (!userId) {
		return {
			actorKind: "guest",
			actorUserId: null,
			actorRole: "guest",
			actorName: null,
			actorEmail: null,
		}
	}
	const [user] = await db
		.select({ name: users.name, email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const email = user?.email?.trim() || null
	let role = appRole?.trim() || "user"
	if (userId === access.enpUserId) {
		role = "enp"
	} else if (email) {
		const projectIds = await projectIdsForQsignDocumentAccess(access)
		const [signer] = await db
			.select({ role: quicksignSigners.role })
			.from(quicksignSigners)
			.where(
				and(
					inArray(quicksignSigners.projectId, projectIds),
					sql`lower(${quicksignSigners.email}) = ${email.toLowerCase()}`
				)
			)
			.limit(1)
		if (signer?.role) role = signer.role === "notary" ? "enp" : signer.role
	}
	return {
		actorKind: "user",
		actorUserId: userId,
		actorRole: role,
		actorName: user?.name?.trim() || null,
		actorEmail: email,
	}
}

/**
 * Appends one access log entry. Best-effort by design: a logging failure is reported
 * and swallowed, so it can never turn a legitimate open into an error for the reader.
 */
export async function recordQsignDocumentAccess(input: {
	access: QsignDocumentAccessRow
	event: QsignDocumentAccessEvent
	channel: QsignDocumentAccessChannel
	req: Request | null | undefined
	/** Signed-in user, when any. Falls back to the request's resolved session. */
	userId?: string | null
	appRole?: string | null
	accessSessionId?: string | null
	/** Event detail, e.g. old/new values for `view_setting_changed`, or `identity`. */
	metadata?: Record<string, unknown> | null
	/**
	 * The identity declared on the verify page. A guest (no session) is logged under the
	 * declared name and email; a signed-in reader keeps their account as the actor and the
	 * declaration rides in `metadata.identity` either way.
	 */
	declared?: { name: string; email: string } | null
	now?: Date
}): Promise<void> {
	try {
		const session = (input.req?.qlegalSessionContext ?? null) as QlegalSessionContext | null
		const userId = input.userId ?? session?.userId ?? null
		const appRole = input.appRole ?? session?.role ?? null
		const actor = await resolveActor(input.access, userId, appRole)
		const facts = documentAccessRequestFacts(input.req)
		await db.insert(qsignDocumentAccessEvents).values({
			accessId: input.access.id,
			event: input.event,
			channel: input.channel,
			...actor,
			...(actor.actorKind === "guest" && input.declared
				? { actorName: input.declared.name, actorEmail: input.declared.email }
				: {}),
			accessSessionId: input.accessSessionId ?? null,
			...facts,
			metadata: input.metadata ?? null,
			createdAt: input.now ?? new Date(),
		})
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		log.warn(
			`Could not record ${input.event} (${input.channel}) for qsign document access ${input.access.id}: ${detail.slice(0, 200)}`
		)
	}
}

/**
 * Records an open of a QuickSign project's sealed package from an in-app viewer (ENB,
 * QuickSign, meeting, compliance). A project without a qsign access row (DocOnChain,
 * DocuSign, or not sealed yet) records nothing.
 */
export async function recordQsignDocumentOpenForProject(input: {
	projectId: string
	event: Extract<QsignDocumentAccessEvent, "opened" | "downloaded">
	channel: QsignDocumentAccessChannel
	req: Request | null | undefined
}): Promise<void> {
	try {
		const access = await findQsignDocumentAccessForProject(input.projectId)
		if (!access) return
		await recordQsignDocumentAccess({ ...input, access })
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		log.warn(
			`Could not resolve qsign access for project ${input.projectId}: ${detail.slice(0, 200)}`
		)
	}
}
