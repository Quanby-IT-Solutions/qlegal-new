import { ORPCError } from "@orpc/server"
import { and, eq, isNotNull, isNull, or } from "drizzle-orm"

import {
	appointments,
	quicksignProjects,
	quicksignSigners,
	signingDocumentFields,
	users,
} from "@repo/db/schema"

import { currentBrand } from "@/common/brand/brand-context"
import { db } from "@/common/database/database.client"

/** The brand being served (the request's), matching the web's `registered ${brand.shortName} account`. */
export function materializeSignerAccountMessage(shortName = currentBrand().shortName): string {
	return `Every signer needs a ${shortName} account before the signing session can be prepared. Ask them to accept their invite, then try again.`
}

type FieldRow = typeof signingDocumentFields.$inferSelect
type MaterializeTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** The geometry and owner of a hand-placed field, used to tell whether the copies are current. */
function fieldShape(field: {
	signerUserId: string | null
	role: string
	type: string
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
	label: string | null
}) {
	return [
		field.signerUserId,
		field.role,
		field.type,
		field.page,
		field.x,
		field.y,
		field.width,
		field.height,
		field.rotation,
		field.label ?? "",
	].join("|")
}

function sameShapes(a: readonly string[], b: readonly string[]) {
	if (a.length !== b.length) return false
	const left = [...a].sort()
	const right = [...b].sort()
	return left.every((value, index) => value === right[index])
}

export type MaterializeQsignFieldsResult =
	| { status: "copied"; count: number }
	| { status: "current" | "no_fields" | "signed" }

/**
 * T-012 (Q1): an IEN QSign document is plotted once, in quicksign scope, before Prepare.
 * Parties sign on /ien-sign and the ENP seals in meeting scope, so Prepare copies the
 * plotted hand-placed fields into meeting scope (appointment + document), owned by each
 * signer's platform user. The locked notary certificate slot is not copied: meeting scope
 * creates its own.
 *
 * - Idempotent: a copy that already matches the plot is left alone.
 * - Never touches meeting fields once any of them is signed.
 * - Fails closed when a signer has no platform user (they could never sign). Only the main
 *   ENP's own notary row may stand in for the ENP; an additional ENP's row with no user fails.
 * - A project with no quicksign-scope fields (REN, meeting-placed documents) is a no-op.
 *
 * Pass `outer` to run inside a caller's transaction (markPlotComplete sets the plot in it).
 */
export async function materializeQsignFieldsToMeetingScope(
	args: {
		projectId: string
		appointmentId: string
		documentFileObjectId: string
		enpUserId: string
	},
	outer?: MaterializeTx
): Promise<MaterializeQsignFieldsResult> {
	const run = async (tx: MaterializeTx): Promise<MaterializeQsignFieldsResult> => {
		// Same order as the signing transactions: the appointment, then the project.
		await tx
			.select({ id: appointments.id })
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.for("update")
		await tx
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, args.projectId))
			.for("update")

		const plotted = await tx
			.select()
			.from(signingDocumentFields)
			.where(
				and(
					eq(signingDocumentFields.quicksignProjectId, args.projectId),
					isNull(signingDocumentFields.purpose)
				)
			)
		if (plotted.length === 0) return { status: "no_fields" as const }

		const meetingScope = and(
			eq(signingDocumentFields.appointmentId, args.appointmentId),
			eq(signingDocumentFields.documentFileObjectId, args.documentFileObjectId)
		)
		const [signed] = await tx
			.select({ id: signingDocumentFields.id })
			.from(signingDocumentFields)
			.where(
				and(
					meetingScope,
					or(
						isNotNull(signingDocumentFields.signedAt),
						isNotNull(signingDocumentFields.signatureValue)
					)
				)
			)
			.limit(1)
		if (signed) return { status: "signed" as const }

		const signers = await tx
			.select({
				id: quicksignSigners.id,
				role: quicksignSigners.role,
				email: quicksignSigners.email,
				userId: quicksignSigners.userId,
			})
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, args.projectId))
		const signerById = new Map(signers.map(signer => [signer.id, signer]))
		const [enp] = await tx
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, args.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim().toLowerCase() ?? ""
		const isMainEnpRow = (signer: { role: string; email: string } | undefined) =>
			signer?.role === "notary" && enpEmail !== "" && signer.email.trim().toLowerCase() === enpEmail

		const now = new Date()
		const copies = plotted.map((field: FieldRow) => {
			const signer = field.quicksignSignerId ? signerById.get(field.quicksignSignerId) : undefined
			// A signer row with no user is the ENP only when it is the main ENP's own notary row.
			const ownerUserId =
				signer?.userId ?? field.signerUserId ?? (isMainEnpRow(signer) ? args.enpUserId : null)
			if (!ownerUserId) {
				throw new ORPCError("BAD_REQUEST", { message: materializeSignerAccountMessage() })
			}
			return {
				id: crypto.randomUUID(),
				quicksignProjectId: null,
				appointmentId: args.appointmentId,
				documentFileObjectId: args.documentFileObjectId,
				quicksignSignerId: null,
				signerUserId: ownerUserId,
				role: field.role,
				type: field.type,
				page: field.page,
				x: field.x,
				y: field.y,
				width: field.width,
				height: field.height,
				rotation: field.rotation,
				label: field.label,
				purpose: null,
				signatureValue: null,
				signatureType: null,
				signedAt: null,
				createdAt: now,
				updatedAt: now,
			}
		})

		const handPlaced = and(meetingScope, isNull(signingDocumentFields.purpose))
		const existing = await tx.select().from(signingDocumentFields).where(handPlaced)
		if (sameShapes(existing.map(fieldShape), copies.map(fieldShape))) {
			return { status: "current" as const }
		}
		await tx.delete(signingDocumentFields).where(handPlaced)
		await tx.insert(signingDocumentFields).values(copies)
		return { status: "copied" as const, count: copies.length }
	}
	return outer ? run(outer) : db.transaction(run)
}
