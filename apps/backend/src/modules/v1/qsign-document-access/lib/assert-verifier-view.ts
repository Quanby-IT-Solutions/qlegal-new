import { HttpException } from "@nestjs/common"

import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"
import { qsignDocumentRoleOf } from "./qsign-document-party"
import { effectiveVerifierView } from "./verifier-view-setting"

export const VERIFIER_VIEW_DISABLED =
	"The principal has turned off viewing of this document for others. Parties and the notary can still open it by signing in."

/**
 * Enforces the principal's "who can view" setting on the password path: when viewing is
 * off (or its 24h / 1 week window ran out), only a signed-in party or the ENP may unlock
 * or read with a token. Parties and the ENP are never locked out by their own setting.
 */
export async function assertVerifierViewAllowed(
	access: QsignDocumentAccessRow,
	userId: string | null | undefined
): Promise<void> {
	if (effectiveVerifierView(access).allowed) return
	if (await qsignDocumentRoleOf(access, userId)) return
	throw new HttpException(
		{
			message: VERIFIER_VIEW_DISABLED,
			error: { code: "VERIFIER_VIEW_DISABLED", message: VERIFIER_VIEW_DISABLED },
		},
		403
	)
}
