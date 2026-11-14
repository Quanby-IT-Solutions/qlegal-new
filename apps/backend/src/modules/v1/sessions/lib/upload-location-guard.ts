import { ORPCError } from "@orpc/server"
import { and, desc, eq, gte, sql } from "drizzle-orm"

import {
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE,
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE,
} from "@repo/contracts"
import { auditEvents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { recordUploadLocationEvent } from "@/common/metrics/observe-location-verdict"
import { env } from "@/config/env.config"

/**
 * Audit event type for upload-scoped location verification. Distinct from the lobby's
 * `session_location_verify`, whose lookups are appointment-bound and must never see these rows.
 */
export const UPLOAD_LOCATION_AUDIT_EVENT = "upload_location_verify"

const DEFAULT_UPLOAD_LOCATION_TTL_MIN = 30

/** True only for the exact string `"true"`; unset (the default) and anything else is off. */
export function isUploadLocationEnforcementEnabled(): boolean {
	return env.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED === "true"
}

/** TTL in minutes; falls back to the default if the env value is missing or not a positive number. */
function uploadLocationTtlMinutes(): number {
	const raw = Number(env.SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN)
	return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_UPLOAD_LOCATION_TTL_MIN
}

/**
 * Whether this user has an allowed `upload_location_verify` row inside the TTL. Blocked
 * attempts never count. Honors the development-only `SESSION_DEV_RELAX_LOCATION` bypass the
 * lobby join-token gate uses.
 */
export async function hasRecentAllowedUploadLocation(userId: string): Promise<boolean> {
	if (env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_LOCATION === "true") return true

	const cutoff = new Date(Date.now() - uploadLocationTtlMinutes() * 60_000)
	const rows = await db
		.select({ id: auditEvents.id })
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.actorUserId, userId),
				eq(auditEvents.eventType, UPLOAD_LOCATION_AUDIT_EVENT),
				gte(auditEvents.occurredAt, cutoff),
				sql`${auditEvents.payload}->>'allowed' = 'true'`
			)
		)
		.orderBy(desc(auditEvents.occurredAt))
		.limit(1)
	return rows.length > 0
}

/** Who is running the guard; used only as a metric label. */
export type UploadLocationGuardCaller = "create" | "enterprise_intake"

/**
 * Server enforcement of the client upload location gate.
 *
 * - Flag off (default): returns immediately, no lookup.
 * - Anything other than a notarization (a missing purpose means notarization): returns, no lookup.
 * - Otherwise requires a recent allowed upload record for `userId`, else throws `FORBIDDEN` with
 *   the stable `UPLOAD_LOCATION_VERIFICATION_REQUIRED` code in `data.code`. The error carries no
 *   coordinates, country, IP or provider detail, and one code covers every cause.
 *
 * Read-only, so a caller with side effects may run it first and again inside `create`.
 */
export async function assertUploadLocationVerified(args: {
	userId: string
	appointmentPurpose: string | null | undefined
	caller: UploadLocationGuardCaller
}): Promise<void> {
	if (!isUploadLocationEnforcementEnabled()) return
	if ((args.appointmentPurpose ?? "notarization") !== "notarization") return
	if (await hasRecentAllowedUploadLocation(args.userId)) return

	recordUploadLocationEvent({ event: "enforcement_rejected", reason: args.caller })
	throw new ORPCError("FORBIDDEN", {
		message: UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE,
		data: { code: UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE },
	})
}
