import { and, desc, eq, sql } from "drizzle-orm"

import { quicksignSigners, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { signatureFieldsComplete } from "../../qsign-signing/qsign-signing.placement"

type PlotSigner = {
	id: string
	role: "principal" | "witness" | "notary"
	userId: string | null
	signedAt: Date | null
}

type PlotField = {
	type: string
	signerUserId: string | null
	quicksignSignerId: string | null
	role: string
}

/**
 * T-012 (Q3): a live QSign plot is complete only when every signer who still signs has a
 * signature field, the ENP included. Parties already signed are excluded; a project with no
 * stored notary row has no ENP field, so it is incomplete.
 */
export function qsignPlotFieldsComplete(
	projectId: string,
	signers: readonly PlotSigner[],
	fields: readonly PlotField[]
): boolean {
	const required: { id: string; userId: string | null; role: string }[] = signers.map(signer => ({
		id: signer.id,
		userId: signer.userId,
		role: signer.role,
	}))
	if (!required.some(signer => signer.role === "notary")) {
		required.push({ id: "missing-notary-signer", userId: null, role: "notary" })
	}
	const alreadySigned = new Set(signers.filter(signer => signer.signedAt).map(signer => signer.id))
	return signatureFieldsComplete(required, fields, alreadySigned, {
		kind: "quicksign",
		quicksignProjectId: projectId,
	})
}

/**
 * T-012: the ENP's quicksign_signers row, created once under a per-project advisory lock, so
 * the plotter's signer ids are stable from the first load (no synthetic id swapped on save).
 * The project load and the field replace (qsign-signing ensureQuicksignNotarySigner) both go
 * through here, so the same lock serializes every insert of this row. Returns the row id, or
 * null when the ENP has no profile email (nothing is written).
 */
export async function ensureQsignNotarySignerRow(
	projectId: string,
	enpUserId: string
): Promise<string | null> {
	return db.transaction(async tx => {
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["qsign-notary-signer", projectId])}, 0))`
		)
		const [existing] = await tx
			.select({ id: quicksignSigners.id })
			.from(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, projectId), eq(quicksignSigners.role, "notary")))
			// The main ENP's own row first, when an additional ENP also has a notary row.
			.orderBy(desc(sql`coalesce(${quicksignSigners.userId} = ${enpUserId}, false)`))
			.limit(1)
		if (existing) return existing.id
		const [enp] = await tx
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		const email = enp?.email?.trim()
		if (!email) return null
		const nameParts = enp?.name?.trim().split(/\s+/).filter(Boolean) ?? []
		const now = new Date()
		const id = crypto.randomUUID()
		await tx.insert(quicksignSigners).values({
			id,
			projectId,
			firstName: nameParts[0] ?? "ENP",
			lastName: nameParts.slice(1).join(" "),
			email,
			role: "notary",
			sequenceOrder: 0,
			userId: enpUserId,
			signedAt: null,
			createdAt: now,
			updatedAt: now,
		})
		return id
	})
}
