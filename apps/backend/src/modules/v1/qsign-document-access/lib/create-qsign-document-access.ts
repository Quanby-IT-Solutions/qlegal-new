import type { SigningScope } from "@repo/contracts"
import { qsignDocumentAccess } from "@repo/db/schema"

import type { SigningTx } from "@/modules/v1/qsign-signing/qsign-signing.lock"

import {
	generateQsignDocumentPassword,
	protectQsignDocumentPassword,
} from "./document-access-password"

/**
 * Records the access gate for a freshly sealed package, on the seal's transaction.
 *
 * `verificationCode` must be the code composition stamped into the QR and footer, so the
 * printed link and the stored row can never disagree. A rollback of the seal removes the
 * row with the package. The password is never stored in plaintext.
 *
 * `password` is the one the seal already generated when the PDF was encrypted with it
 * (QSIGN_ENCRYPT_NOTARIZED_PDF); it must be this exact value or nobody could open the
 * file. Without it a fresh password is generated here, as before.
 */
export async function createQsignDocumentAccess(
	tx: SigningTx,
	input: {
		verificationCode: string
		notarizedFileObjectId: string
		primaryQuicksignProjectId: string
		scope: SigningScope
		enpUserId: string
		sha256: string
		sealedAt: Date
		password?: string | null
	}
): Promise<{ accessId: string }> {
	const password = input.password?.trim() || generateQsignDocumentPassword()
	const stored = await protectQsignDocumentPassword(password)
	const [row] = await tx
		.insert(qsignDocumentAccess)
		.values({
			verificationCode: input.verificationCode,
			notarizedFileObjectId: input.notarizedFileObjectId,
			primaryQuicksignProjectId: input.primaryQuicksignProjectId,
			appointmentId: input.scope.kind === "meeting" ? input.scope.appointmentId : null,
			documentFileObjectId:
				input.scope.kind === "meeting" ? input.scope.documentFileObjectId : null,
			enpUserId: input.enpUserId,
			sha256: input.sha256,
			passwordHash: stored.passwordHash,
			passwordCiphertext: stored.passwordCiphertext,
			sealedAt: input.sealedAt,
			createdAt: input.sealedAt,
		})
		.returning({ id: qsignDocumentAccess.id })
	return { accessId: row!.id }
}
