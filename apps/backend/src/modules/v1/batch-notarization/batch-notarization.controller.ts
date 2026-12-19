import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Patch,
	Post,
	Query,
	Req,
	Res,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import type { Request, Response } from "express"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { BatchNotarizationService, type SessionActor } from "./batch-notarization.service"
import type { PageAnchorMode, TemplateFieldSpec } from "./lib/batch-layout-anchoring"

function requireActor(req: Request): SessionActor {
	const q = req.qlegalSessionContext
	if (!q) throw new BadRequestException("Missing authenticated session")
	return {
		userId: q.userId,
		sessionId: q.sessionId ?? null,
		role: q.role,
		subOrgId: q.subOrgIds?.[0] ?? null,
	}
}

@Controller({ path: "batch-notarization", version: "1" })
@UseGuards(QlegalSessionGuard)
@UseInterceptors(SessionContextInterceptor)
export class BatchNotarizationController {
	constructor(private readonly service: BatchNotarizationService) {}

	@Post("presign-uploads")
	async presignUploads(
		@Req() req: Request,
		@Body() body: { files: { filename: string; sizeBytes: number; contentType?: string }[] }
	) {
		return this.service.presignBatchUploads(requireActor(req), body?.files ?? [])
	}

	@Post("complete-uploads")
	async completeUploads(
		@Req() req: Request,
		@Body()
		body: {
			items: { objectId: string; s3Key: string; filename: string; sizeBytes: number; category?: string }[]
		}
	) {
		return this.service.completeBatchUploads(requireActor(req), body?.items ?? [])
	}

	@Get("requests")
	async listRequests(@Req() req: Request) {
		return this.service.listBatchRequests(requireActor(req))
	}

	@Post("requests")
	async createRequest(
		@Req() req: Request,
		@Body()
		body: {
			title: string
			note?: string | null
			enpUserId?: string | null
			notarizationType: "acknowledgment" | "jurat" | "oath_affirmation" | "copy_certification" | "signature_witnessing"
			sessionMode: "remote" | "in_person"
			documentType: string
			companyRetainerName?: string | null
			parties?: { name: string; email?: string | null; role?: "client" | "witness" }[]
			files: {
				fileObjectId: string
				displayName: string
				documentCategory?: string | null
				pageCount?: number | null
				documentType?: string | null
			}[]
		}
	) {
		return this.service.createBatchRequest(requireActor(req), body)
	}

	@Get("requests/:id")
	async getRequest(
		@Req() req: Request,
		@Param("id") id: string,
		@Query("category") category?: string
	) {
		return this.service.getBatchRequest(requireActor(req), id, category)
	}

	@Patch("requests/:id/files/category")
	async bulkUpdateCategory(
		@Req() req: Request,
		@Param("id") id: string,
		@Body() body: { fileObjectIds: string[]; category: string }
	) {
		return this.service.bulkUpdateCategory(
			requireActor(req),
			id,
			body?.fileObjectIds ?? [],
			body?.category ?? "Other"
		)
	}

	@Patch("requests/:id/review-decisions")
	async applyReviewDecisions(
		@Req() req: Request,
		@Param("id") id: string,
		@Body()
		body: {
			approveAllClean?: boolean
			exclusions?: { fileObjectId: string; excluded: boolean; reason?: string | null }[]
		}
	) {
		return this.service.applyReviewDecisions(requireActor(req), id, body ?? {})
	}

	@Post("requests/:id/quote")
	async issueQuote(
		@Req() req: Request,
		@Param("id") id: string,
		@Body()
		body: {
			perDocumentFeePhp: number
			paymentChannel: "paymongo" | "billing_arrangement"
			billingAccountId?: string | null
			quoteNotes?: string | null
		}
	) {
		return this.service.issueBatchQuote(requireActor(req), id, body)
	}

	@Get("layout-presets")
	async listPresets(
		@Req() req: Request,
		@Query("subOrgId") subOrgId?: string,
		@Query("category") category?: string
	) {
		return this.service.listLayoutPresets(requireActor(req), subOrgId, category)
	}

	@Post("layout-presets")
	async savePreset(
		@Req() req: Request,
		@Body()
		body: {
			subOrgId?: string
			category: string
			presetName: string
			pageAnchor: PageAnchorMode
			pageOffset?: number
			referenceWidthPt?: number
			referenceHeightPt?: number
			fields: TemplateFieldSpec[]
		}
	) {
		return this.service.saveLayoutPreset(requireActor(req), body)
	}

	@Delete("layout-presets/:presetId")
	async deletePreset(@Req() req: Request, @Param("presetId") presetId: string) {
		return this.service.deleteLayoutPreset(requireActor(req), presetId)
	}

	@Post("appointments/:appointmentId/apply-layout")
	async applyLayout(
		@Req() req: Request,
		@Param("appointmentId") appointmentId: string,
		@Body()
		body: {
			category?: string | null
			presetId?: string | null
			sourceFileObjectId?: string | null
			pageAnchor: PageAnchorMode
			pageOffset?: number
			fields?: TemplateFieldSpec[]
			referenceWidthPt?: number
			referenceHeightPt?: number
			skipOverriddenFileIds?: string[]
		}
	) {
		return this.service.applyLayoutToCategory(requireActor(req), appointmentId, body)
	}

	@Post("appointments/:appointmentId/sign-all")
	async signAll(
		@Req() req: Request,
		@Param("appointmentId") appointmentId: string,
		@Body()
		body: {
			signatureType: "drawn" | "typed" | "uploaded" | "default"
			signatureValue: string
			assentVersionId: string
		}
	) {
		return this.service.signAllBatchDocuments(requireActor(req), appointmentId, body)
	}

	@Post("appointments/:appointmentId/seal-batch")
	async sealBatch(
		@Req() req: Request,
		@Param("appointmentId") appointmentId: string,
		@Body() body: { assentVersionId: string }
	) {
		return this.service.enqueueBatchSeal(requireActor(req), appointmentId, body)
	}

	@Get("appointments/:appointmentId/seal-status")
	async getSealStatus(
		@Req() req: Request,
		@Param("appointmentId") appointmentId: string,
		@Query("batchRunId") batchRunId?: string
	) {
		return this.service.getBatchSealStatus(requireActor(req), appointmentId, batchRunId)
	}

	@Post("appointments/:appointmentId/retry-failed")
	async retryFailed(@Req() req: Request, @Param("appointmentId") appointmentId: string) {
		return this.service.retryFailedBatchSealJobs(requireActor(req), appointmentId)
	}

	@Get("appointments/:appointmentId/manifest.csv")
	async downloadManifest(
		@Param("appointmentId") appointmentId: string,
		@Res() res: Response
	) {
		const { filename, csv } = await this.service.buildBatchManifestCsvExport(appointmentId)
		res.setHeader("Content-Type", "text/csv; charset=utf-8")
		res.setHeader("Content-Disposition", `attachment; filename="${filename}"`)
		res.send(csv)
	}

	@Get("appointments/:appointmentId/download-zip")
	async downloadZip(
		@Param("appointmentId") appointmentId: string,
		@Res() res: Response
	) {
		const { filename, buffer } = await this.service.buildBatchZipArchive(appointmentId)
		res.setHeader("Content-Type", "application/zip")
		res.setHeader("Content-Disposition", `attachment; filename="${filename}"`)
		res.setHeader("Content-Length", String(buffer.byteLength))
		res.send(buffer)
	}
}
