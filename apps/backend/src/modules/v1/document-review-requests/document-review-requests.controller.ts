import { Controller, Get, Param, Req, Res } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { resolveRmsHandoffUploadBypass } from "@/modules/v1/partner/lib/rms-handoff"

import { DocumentReviewRequestsService } from "./document-review-requests.service"
import { normalizeIdempotencyKey } from "./lib/request-idempotency"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

function resolveQlegalContext(
	context: unknown,
	session: UserSession,
	req: Request
): QlegalSessionContext {
	const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
	const sessionUserId = session.user?.id ?? null

	if (qlegal?.userId) {
		if (sessionUserId && sessionUserId !== qlegal.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}

	if (!sessionUserId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	return {
		userId: sessionUserId,
		sessionId: "unknown",
		role: "none",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

@Controller()
export class DocumentReviewRequestsController {
	constructor(private readonly service: DocumentReviewRequestsService) {}

	@Implement(v1.documentReviewRequest.getByDmsBatch)
	async getByDmsBatch(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.getByDmsBatch).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.getByDmsBatch(resolveQlegalContext(context, session, req), input.batchId)
		})
	}

	@Implement(v1.documentReviewRequest.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.list).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.list(qlegal)
		})
	}

	@Implement(v1.documentReviewRequest.listAvailableDocuments)
	async listAvailableDocuments(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.listAvailableDocuments).handler(
			async ({ context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.listAvailableDocuments(qlegal)
			}
		)
	}

	@Implement(v1.documentReviewRequest.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.get).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.getOne(qlegal, input.id)
		})
	}

	@Implement(v1.documentReviewRequest.listEdstDocuments)
	async listEdstDocuments(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.listEdstDocuments).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.listEdstDocuments(qlegal, input.id)
			}
		)
	}

	@Implement(v1.documentReviewRequest.updateDocumentEdst)
	async updateDocumentEdst(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.updateDocumentEdst).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.updateDocumentEdst(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.create)
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.create).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			const key = req.headers["idempotency-key"]
			// Only a DMS batch ties the key to dmsBatchId. The mobile app sends an
			// Idempotency-Key on every create without a DMS batch; refusing those
			// meant no request could be created from the phone.
			if (key && input.dmsBatchId && key !== input.dmsBatchId)
				throw new ORPCError("BAD_REQUEST", { message: "Idempotency-Key must match dmsBatchId" })
			// Mobile resend protection; a DMS batch keeps its own dmsBatchId replay check. Passed
			// only when the client sent one, so a request without a key is created exactly as before.
			// Read before anything else runs: an over-long key is refused (400) here.
			const idempotencyKey = input.dmsBatchId ? null : normalizeIdempotencyKey(key)
			// Partner-delegated calls (the DMS partner server has no browser, so no GPS) are the only
			// exemption from upload location enforcement. `req.partnerDelegation` is assigned solely by
			// the delegation middleware after it validates the API key and linked-user token; it is
			// never derived from a header, a body field or the user's role.
			//
			// The RMS handoff is also ungated (decided). It is the one other server-set bypass: it is
			// true only when the input carries an `rmsHandoffToken` that the server itself validates
			// (a real, unexpired, unused token claimed by THIS authenticated user, whose staged file
			// is the input's only document). Any failure resolves to null: gated as normal.
			const rmsBypass = req.partnerDelegation
				? null
				: await resolveRmsHandoffUploadBypass({
						userId: qlegal.userId,
						token: input.rmsHandoffToken,
						fileObjectIds: input.documents.map(doc => doc.fileObjectId),
					})
			// `rmsHandoffId` tells `create` which handoff to claim atomically in its transaction, so two
			// concurrent creates with one token cannot both succeed.
			return this.service.create(qlegal, input, {
				skipUploadLocationCheck: Boolean(req.partnerDelegation) || rmsBypass !== null,
				rmsHandoffId: rmsBypass?.handoffId,
				...(idempotencyKey ? { idempotencyKey } : {}),
			})
		})
	}

	@Implement(v1.documentReviewRequest.listEnpClients)
	async listEnpClients(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.listEnpClients).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.listEnpClients(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.listFailedUploadAttempts)
	async listFailedUploadAttempts(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.listFailedUploadAttempts).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.listFailedUploadAttempts(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.createByEnpWithQuote)
	async createByEnpWithQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.createByEnpWithQuote).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.createByEnpWithQuote(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.approve)
	async approve(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.approve).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.approve(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.advanceQuicksign)
	async advanceQuicksign(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.advanceQuicksign).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.advanceQuicksign(qlegal, input.id)
			}
		)
	}

	@Implement(v1.documentReviewRequest.prepareQuicksignSigning)
	async prepareQuicksignSigning(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.prepareQuicksignSigning).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.prepareQuicksignSigning(qlegal, input.id, {
					scope: input.scope,
					projectId: input.projectId,
				})
			}
		)
	}

	@Implement(v1.documentReviewRequest.sendQuote)
	async sendQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.sendQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.sendQuote(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.acceptQuote)
	async acceptQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.acceptQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.acceptQuote(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.saveHybridParticipants)
	async saveHybridParticipants(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.saveHybridParticipants).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.saveHybridParticipants(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.selectOffer)
	async selectOffer(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.selectOffer).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.selectOffer(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.ensureQuoteAppointment)
	async ensureQuoteAppointment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.ensureQuoteAppointment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.ensureQuoteAppointment(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.declineQuote)
	async declineQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.declineQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.declineQuote(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.reject)
	async reject(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.reject).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.reject(qlegal, input.id, input.rejectionReason)
		})
	}

	@Implement(v1.documentReviewRequest.approveCtc)
	async approveCtc(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.approveCtc).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.approveCtc(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.denyCtc)
	async denyCtc(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.denyCtc).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.denyCtc(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.getCtcRequestLetterPdf)
	async getCtcRequestLetterPdf(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.getCtcRequestLetterPdf).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.getCtcRequestLetterPdf(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.sendCtcQuote)
	async sendCtcQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.sendCtcQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.sendCtcQuote(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.startCtcCertification)
	async startCtcCertification(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.startCtcCertification).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.startCtcCertification(qlegal, input.id)
			}
		)
	}

	@Implement(v1.documentReviewRequest.getCtcLetterPdf)
	async getCtcLetterPdf(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.getCtcLetterPdf).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.getCtcLetterPdf(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.cancel)
	async cancel(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.cancel).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.cancel(qlegal, input.id, input.poolAction)
		})
	}

	@Implement(v1.documentReviewRequest.replaceFile)
	async replaceFile(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.replaceFile).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.replaceFile(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.uploadFileVersion)
	async uploadFileVersion(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.uploadFileVersion).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.uploadFileVersion(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.removeFile)
	async removeFile(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.removeFile).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.removeFile(qlegal, input)
		})
	}

	@Implement(v1.documentReviewRequest.claim)
	async claim(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.claim).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.claim(qlegal, input.id)
		})
	}

	@Implement(v1.documentReviewRequest.acceptAssignedEnp)
	async acceptAssignedEnp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.acceptAssignedEnp).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.acceptAssignedEnp(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.denyAssignedEnp)
	async denyAssignedEnp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.denyAssignedEnp).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.denyAssignedEnp(qlegal, input)
			}
		)
	}

	@Implement(v1.documentReviewRequest.getClientKycId)
	async getClientKycId(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.documentReviewRequest.getClientKycId).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.getClientKycId(qlegal, input.id, input.fileObjectId)
			}
		)
	}
}

@Controller({ path: "document-review-requests", version: "1" })
export class DmsNotarizedResultsController {
	constructor(private readonly service: DocumentReviewRequestsService) {}
	@Get(":id/dms-results/:fileId/content")
	async download(
		@Req() req: Request,
		@Session() session: UserSession,
		@Param("id") id: string,
		@Param("fileId") fileId: string,
		@Res() res: Response
	) {
		requireAuthSession(session)
		const ctx = resolveQlegalContext({}, session, req)
		const bytes = await this.service.downloadDmsResult(ctx, id, fileId)
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader("Content-Length", String(bytes.length))
		res.setHeader("Content-Disposition", 'attachment; filename="notarized.pdf"')
		res.setHeader("Cache-Control", "private, no-store")
		res.setHeader("X-Content-Type-Options", "nosniff")
		res.send(bytes)
	}

	/** RON-151: the certified copy (sealed PDF) of a released Certified True Copy. */
	@Get(":id/ctc-certified-pdf")
	async ctcCertifiedPdf(
		@Req() req: Request,
		@Session() session: UserSession,
		@Param("id") id: string,
		@Res() res: Response
	) {
		requireAuthSession(session)
		const ctx = resolveQlegalContext({}, session, req)
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		await this.service.streamCtcCertifiedPdf(ctx, id, res, { download })
	}

	/** RON-151: the password that opens the certified copy, if it has one. */
	@Get(":id/ctc-certified-pdf/password")
	async ctcCertifiedPdfPassword(
		@Req() req: Request,
		@Session() session: UserSession,
		@Param("id") id: string,
		@Res({ passthrough: true }) res: Response
	) {
		requireAuthSession(session)
		const ctx = resolveQlegalContext({}, session, req)
		res.setHeader("Cache-Control", "private, no-store")
		return this.service.getCtcCertifiedCopyPassword(ctx, id)
	}
}
