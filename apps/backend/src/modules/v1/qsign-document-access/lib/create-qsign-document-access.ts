import type { SigningScope } from "@repo/contracts"
import { qsignDocumentAccess } from "@repo/db/schema"

import type { SigningTx } from "@/modules/v1/qsign-signing/qsign-signing.lock"

import { protectQsignDocumentPassword } from "./document-access-password"

/**
 * Records the access gate for a freshly sealed package, on the seal's transaction.
 *
 * `verificationCode` must be the code composition stamped into the QR and footer, so the
 * printed link and the stored row can never disagree. A rollback of the seal removes the
 * row with the package.
 *
 * `password` is the optional verification-page password. The seal passes none for new
 * packages (passwordless): parties and the ENP open via signed-in session; others use the
 * Tier 2 email code. When a non-empty password is passed (legacy corrections that reuse one),
 * it is hashed and optionally encrypted at rest — never stored in plaintext. It is not a
 * PDF open password (new notarized PDFs have none). Packages sealed earlier with
 * QSIGN_ENCRYPT_NOTARIZED_PDF used this value as their PDF open password and still open
 * with it.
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
	const password = input.password?.trim() || null
	const stored = password ? await protectQsignDocumentPassword(password) : null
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
			passwordHash: stored?.passwordHash ?? null,
			passwordCiphertext: stored?.passwordCiphertext ?? null,
			sealedAt: input.sealedAt,
			createdAt: input.sealedAt,
		})
		.returning({ id: qsignDocumentAccess.id })
	return { accessId: row!.id }
}
