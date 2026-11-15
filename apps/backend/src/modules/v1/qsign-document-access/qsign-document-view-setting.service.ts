import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import type { VerifierViewMode, VerifierViewSetting } from "@repo/contracts"
import { qsignDocumentAccess } from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"

import {
	findQsignDocumentAccessByCode,
	type QsignDocumentAccessRow,
} from "./lib/qsign-document-access.lookup"
import { qsignDocumentRoleOf } from "./lib/qsign-document-party"
import {
	recordQsignDocumentAccess,
	type QsignDocumentAccessChannel,
} from "./lib/record-qsign-document-access"
import { effectiveVerifierView, verifierViewExpiryFor } from "./lib/verifier-view-setting"

const NOT_FOUND = "No notarized document matches this verification code."
const NOT_ALLOWED = "Only the principal or the notary of this document can change who can view it."

/**
 * The principal's consent for verifiers to open the full document (SC QR Verification V3).
 * Readable and changeable only by the document's principal(s) and its ENP, through their
 * own sign-in. With several principals, any of them may change it and the latest change
 * wins; every change is written to the document's access log with the old and new value.
 */
@Injectable()
export class QsignDocumentViewSettingService {
	private async authorizeChanger(code: string, userId: string | null | undefined) {
		const access = await findQsignDocumentAccessByCode(code)
		if (!access) throw new NotFoundException(NOT_FOUND)
		const role = await qsignDocumentRoleOf(access, userId)
		if (role !== "principal" && role !== "enp") throw new ForbiddenException(NOT_ALLOWED)
		return { access, role }
	}

	private present(
		access: QsignDocumentAccessRow,
		viewerRole: "principal" | "enp"
	): VerifierViewSetting {
		return {
			...effectiveVerifierView(access),
			verificationCode: formatVerificationCode(access.verificationCode),
			changedAt: access.verifierViewChangedAt?.toISOString() ?? null,
			viewerRole,
		}
	}

	async get(code: string, req: Request): Promise<VerifierViewSetting> {
		const { access, role } = await this.authorizeChanger(code, req.qlegalSessionContext?.userId)
		return this.present(access, role)
	}

	async update(
		code: string,
		mode: VerifierViewMode,
		req: Request,
		channel: QsignDocumentAccessChannel
	): Promise<VerifierViewSetting> {
		const userId = req.qlegalSessionContext?.userId ?? null
		const { access, role } = await this.authorizeChanger(code, userId)
		const now = new Date()
		const expiresAt = verifierViewExpiryFor(mode, now)
		const [updated] = await db
			.update(qsignDocumentAccess)
			.set({
				verifierViewMode: mode,
				verifierViewExpiresAt: expiresAt,
				verifierViewChangedAt: now,
				verifierViewChangedByUserId: userId,
			})
			.where(eq(qsignDocumentAccess.id, access.id))
			.returning()
		await recordQsignDocumentAccess({
			access,
			event: "view_setting_changed",
			channel,
			req,
			userId,
			metadata: {
				from: access.verifierViewMode,
				to: mode,
				previousExpiresAt: access.verifierViewExpiresAt?.toISOString() ?? null,
				expiresAt: expiresAt?.toISOString() ?? null,
				changedByRole: role,
			},
			now,
		})
		return this.present(updated ?? access, role)
	}
}
