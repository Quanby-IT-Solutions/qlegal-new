import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, eq, gte, inArray } from "drizzle-orm"

import {
	auditEvents,
	clientProfiles,
	dailyLivenessValidations,
	enpProfiles,
	livenessValidations,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { manilaCalendarDate } from "../../sessions/lib/manila-calendar-date"

const log = new Logger("EscalateFaceAuthFailures")

const DAY_MS = 24 * 60 * 60 * 1000

type AttemptRow = { status: string; decisionJson: unknown; createdAt: Date }

function isFaceAuthMismatch(row: AttemptRow): boolean {
	if (row.status !== "fail") return false
	const decision = row.decisionJson
	return (
		typeof decision === "object" &&
		decision !== null &&
		(decision as { faceAuthMatch?: unknown }).faceAuthMatch === "no"
	)
}

/** Face-auth mismatches since the most recent pass, newest first. */
export function countConsecutiveFaceAuthFailures(rows: AttemptRow[]): number {
	const ordered = rows.toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
	let count = 0
	for (const row of ordered) {
		if (row.status === "pass") break
		if (isFaceAuthMismatch(row)) count += 1
	}
	return count
}

/**
 * Repeated face-auth mismatches against the enrolled face mean the verified identity can no longer
 * be trusted for this account: drop it to `unverified` so the user must complete full KYC again.
 */
export async function escalateRepeatedFaceAuthFailures(
	userId: string,
	now = new Date()
): Promise<{ reset: boolean; failures: number }> {
	const threshold = env.HYPERVERGE_FACEAUTH_MAX_DAILY_FAILURES ?? 3

	const [dailyRows, sessionRows] = await Promise.all([
		db
			.select({
				status: dailyLivenessValidations.status,
				decisionJson: dailyLivenessValidations.decisionJson,
				createdAt: dailyLivenessValidations.createdAt,
			})
			.from(dailyLivenessValidations)
			.where(
				and(
					eq(dailyLivenessValidations.userId, userId),
					eq(dailyLivenessValidations.validForDate, manilaCalendarDate(now)),
					inArray(dailyLivenessValidations.status, ["pass", "fail"])
				)
			),
		db
			.select({
				status: livenessValidations.status,
				decisionJson: livenessValidations.decisionJson,
				createdAt: livenessValidations.createdAt,
			})
			.from(livenessValidations)
			.where(
				and(
					eq(livenessValidations.userId, userId),
					gte(livenessValidations.createdAt, new Date(now.getTime() - DAY_MS)),
					inArray(livenessValidations.status, ["pass", "fail"])
				)
			),
	])

	const failures = countConsecutiveFaceAuthFailures([...dailyRows, ...sessionRows])
	if (failures < threshold) return { reset: false, failures }

	const resetSet = {
		identityStatus: "unverified" as const,
		identityVerifiedAt: null,
		updatedAt: now,
	}
	const [enpReset, clientReset] = await Promise.all([
		db
			.update(enpProfiles)
			.set(resetSet)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.identityStatus, "verified")))
			.returning({ subOrgId: enpProfiles.subOrgId }),
		db
			.update(clientProfiles)
			.set(resetSet)
			.where(and(eq(clientProfiles.userId, userId), eq(clientProfiles.identityStatus, "verified")))
			.returning({ subOrgId: clientProfiles.subOrgId }),
	])
	const resetRow = enpReset[0] ?? clientReset[0]
	if (!resetRow) return { reset: false, failures }

	await db.insert(auditEvents).values({
		id: randomUUID(),
		actorUserId: null,
		subOrgId: resetRow.subOrgId ?? null,
		eventType: "hyperverge_faceauth_identity_reset",
		targetTable: enpReset[0] ? "enp_profiles" : "client_profiles",
		targetId: userId,
		payload: { failures, threshold },
		occurredAt: now,
	})
	log.warn(`FACEAUTH_IDENTITY_RESET userId=${userId} failures=${failures} threshold=${threshold}`)
	return { reset: true, failures }
}
