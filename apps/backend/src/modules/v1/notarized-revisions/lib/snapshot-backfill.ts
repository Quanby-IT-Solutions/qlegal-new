import { eq } from "drizzle-orm"

import { qsignRenderSnapshots } from "@repo/db/schema"
import { clauseKeyForRenderInput } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"
import {
	notarialRenderInputFor,
	type KycLogsSource,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import type { QsignDocumentAccessRow } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { loadNotaryCertificateFieldGeometry } from "@/modules/v1/qsign-signing/qsign-notarize-package"
import { certificateLayoutVersionForNotaryField } from "@/modules/v1/qsign-signing/qsign-notary-certificate-field"

import { parseRenderInput, renderSnapshotValues, type SnapshotState } from "./render-snapshot"

export type RenderSnapshotRow = typeof qsignRenderSnapshots.$inferSelect

export type LoadedSnapshot = SnapshotState & {
	layoutVersion: number
	source: RenderSnapshotRow["source"]
	createdAt: Date
}

export function snapshotFromRow(row: RenderSnapshotRow): LoadedSnapshot {
	return {
		input: parseRenderInput(row.renderInput),
		layoutVersion: row.layoutVersion,
		fieldTextRendered: row.fieldTextRendered,
		sealCards: { ...(row.sealCards ?? {}) },
		textOverlays: [...((row.textOverlays ?? []) as SnapshotState["textOverlays"])],
		source: row.source,
		createdAt: row.createdAt,
	}
}

export async function findRenderSnapshot(accessId: string): Promise<RenderSnapshotRow | null> {
	const [row] = await db
		.select()
		.from(qsignRenderSnapshots)
		.where(eq(qsignRenderSnapshots.accessId, accessId))
		.limit(1)
	return row ?? null
}

/**
 * §2.6: rebuild the render input for a package sealed before seal-time snapshots existed. The
 * values are re-derived live (profile, KYC, ENB), so the editor flags `source = 'backfill'`.
 * Uses the same layout rule the seal used. Idempotent: an existing row is kept.
 */
export async function backfillRenderSnapshot(
	access: Pick<
		QsignDocumentAccessRow,
		"id" | "primaryQuicksignProjectId" | "appointmentId" | "documentFileObjectId" | "sealedAt"
	>,
	options: { kycLogs?: KycLogsSource; dryRun?: boolean } = {}
): Promise<{ inserted: boolean; layoutVersion: number }> {
	const meeting = Boolean(access.appointmentId && access.documentFileObjectId)
	const ref = meeting
		? ({
				kind: "meeting",
				appointmentId: access.appointmentId!,
				documentFileObjectId: access.documentFileObjectId!,
			} as const)
		: ({ kind: "quicksign", projectId: access.primaryQuicksignProjectId } as const)
	const scope = meeting
		? ({
				kind: "meeting",
				appointmentId: access.appointmentId!,
				documentFileObjectId: access.documentFileObjectId!,
			} as const)
		: ({ kind: "quicksign", quicksignProjectId: access.primaryQuicksignProjectId } as const)
	const input = await notarialRenderInputFor(ref, {
		notarizedAt: access.sealedAt,
		...(options.kycLogs ? { kycLogs: options.kycLogs } : {}),
	})
	const field = await db.transaction(tx => loadNotaryCertificateFieldGeometry(tx, scope))
	const layoutVersion = certificateLayoutVersionForNotaryField(
		field,
		input.affiants.length,
		clauseKeyForRenderInput(input)
	)
	if (options.dryRun) return { inserted: false, layoutVersion }
	const rows = await db
		.insert(qsignRenderSnapshots)
		.values(
			renderSnapshotValues({
				accessId: access.id,
				primaryQuicksignProjectId: access.primaryQuicksignProjectId,
				source: "backfill",
				input,
				layoutVersion,
				fieldTextRendered: false,
			})
		)
		.onConflictDoNothing()
		.returning({ id: qsignRenderSnapshots.id })
	return { inserted: rows.length > 0, layoutVersion }
}
