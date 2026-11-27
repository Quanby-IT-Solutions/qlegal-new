import { eq } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import { appointmentDocuments, meetingSignatureRequests } from "@repo/db/schema"
import type { SignatureToMerge } from "@repo/notarial-pdf"

import { loadCeremonySignatures } from "./qsign-notarize-package"
import type { SigningTx } from "./qsign-signing.lock"

export type SealInkProject = {
	signingMode: string | null
	appointmentId: string | null
	documentFileObjectId: string
}

/**
 * The project's appointment: its own link, else the meeting that holds its original document.
 */
export async function resolveSealLinkedAppointmentId(
	tx: SigningTx,
	project: Pick<SealInkProject, "appointmentId" | "documentFileObjectId">
): Promise<string | null> {
	const linked = project.appointmentId?.trim()
	if (linked) return linked

	const [documentLink] = await tx
		.select({ appointmentId: appointmentDocuments.appointmentId })
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.fileObjectId, project.documentFileObjectId))
		.limit(1)
	if (documentLink?.appointmentId) return documentLink.appointmentId

	const [signerLink] = await tx
		.select({ appointmentId: meetingSignatureRequests.appointmentId })
		.from(meetingSignatureRequests)
		.where(eq(meetingSignatureRequests.documentFileObjectId, project.documentFileObjectId))
		.limit(1)
	return signerLink?.appointmentId ?? null
}

/**
 * Every ink mark the seal merges (T-015: shared by the seal and corrected copies so the two can
 * never drift). Pre-signed IEN invitees sign the meeting-scope copy while the ENP seals the
 * QuickSign copy; ENB status is shared between the rosters, but ink is stored per scope, so the
 * invited parties' meeting-scope ink is included.
 */
export async function loadSealInk(
	tx: SigningTx,
	scope: SigningScope,
	project: SealInkProject,
	options: { includeTextFields: boolean }
): Promise<SignatureToMerge[]> {
	const signatures = await loadCeremonySignatures(tx, scope, {
		includeTextFields: options.includeTextFields,
	})
	if (scope.kind !== "quicksign" || project.signingMode !== "pre_signed") return signatures
	const appointmentId = await resolveSealLinkedAppointmentId(tx, project)
	if (!appointmentId) return signatures
	signatures.push(
		...(await loadCeremonySignatures(
			tx,
			{ kind: "meeting", appointmentId, documentFileObjectId: project.documentFileObjectId },
			{ excludeNotary: true, includeTextFields: options.includeTextFields }
		))
	)
	return signatures
}
