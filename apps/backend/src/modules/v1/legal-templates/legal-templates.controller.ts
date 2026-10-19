import { BadRequestException, Body, Controller, Param, Post, Res, Version } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { LegalTemplateRenderRequestSchema } from "@repo/contracts"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { assertEnpSessionAccess } from "@/modules/v1/auth-profile/lib/assert-enp-session-access"

import { LegalTemplatesService } from "./legal-templates.service"
import { PersonalTemplatesService } from "./personal-templates.service"

function resolveQlegalContext(context: unknown, session: UserSession): QlegalSessionContext {
	const qlegal = (context as { qlegal?: QlegalSessionContext | null } | undefined)?.qlegal ?? null
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	if (qlegal?.userId) {
		if (qlegal.userId !== userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}
	return {
		userId,
		sessionId: "unknown",
		role: "none",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

/**
 * Saved documents are an ENP feature; clients fill in and export templates without saving.
 *
 * Checks the ENP profile row, not just `role`: oRPC handlers sometimes hydrate `role: "none"`,
 * which rejected certified ENPs (see {@link assertEnpSessionAccess}).
 */
async function requireEnpUserId(context: unknown, session: UserSession): Promise<string> {
	const qlegal = resolveQlegalContext(context, session)
	try {
		return (await assertEnpSessionAccess(qlegal)).userId
	} catch (error) {
		if (error instanceof ORPCError && error.code === "FORBIDDEN") {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can save documents" })
		}
		throw error
	}
}

@Controller()
export class LegalTemplatesController {
	constructor(
		private readonly service: LegalTemplatesService,
		private readonly personalTemplates: PersonalTemplatesService
	) {}

	@Version("1")
	@Post("legal-templates/forms/:formId/render")
	async renderForm(
		@Param("formId") formId: string,
		@Body() body: unknown,
		@Session() session: UserSession,
		@Res() res: Response
	) {
		const bodyRecord = body && typeof body === "object" ? body : {}
		let input: { formId: string; format: "docx" | "pdf"; values: Record<string, unknown> }
		try {
			input = LegalTemplateRenderRequestSchema.parse({ ...bodyRecord, formId })
		} catch {
			throw new BadRequestException("Invalid legal template render request")
		}

		const rendered = await this.service.prepareRenderedDocument(input, this.createContext(session))
		res.setHeader("Content-Type", rendered.mimeType)
		res.setHeader("Content-Disposition", `attachment; filename="${rendered.fileName}"`)
		return res.send(rendered.buffer)
	}

	@Implement(v1.legalTemplates.listForms)
	async listForms(@Session() session: UserSession) {
		return implement(v1.legalTemplates.listForms).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.listForms({ userId, input })
		})
	}

	@Implement(v1.legalTemplates.createCustomForm)
	async createCustomForm(@Session() session: UserSession) {
		return implement(v1.legalTemplates.createCustomForm).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.createCustomFormFromContract({ userId, input })
		})
	}

	@Implement(v1.legalTemplates.registerUpload)
	async registerUpload(@Session() session: UserSession) {
		return implement(v1.legalTemplates.registerUpload).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.registerUploadFromContract({ userId, input })
		})
	}

	@Implement(v1.legalTemplates.deleteUpload)
	async deleteUpload(@Session() session: UserSession) {
		return implement(v1.legalTemplates.deleteUpload).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.deleteUpload({ userId, formId: input.formId })
		})
	}

	@Implement(v1.legalTemplates.getUploadAccess)
	async getUploadAccess(@Session() session: UserSession) {
		return implement(v1.legalTemplates.getUploadAccess).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.getUploadAccess({ userId, uploadId: input.uploadId })
		})
	}

	@Implement(v1.legalTemplates.validateUpload)
	async validateUpload(@Session() session: UserSession) {
		return implement(v1.legalTemplates.validateUpload).handler(async ({ input, context }) => {
			return this.service.validateUpload(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.listFields)
	async listFields(@Session() session: UserSession) {
		return implement(v1.legalTemplates.listFields).handler(async ({ input, context }) => {
			return this.service.listFields(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.upsertFields)
	async upsertFields(@Session() session: UserSession) {
		return implement(v1.legalTemplates.upsertFields).handler(async ({ input, context }) => {
			return this.service.upsertFields(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.getFormDraft)
	async getFormDraft(@Session() session: UserSession) {
		return implement(v1.legalTemplates.getFormDraft).handler(async ({ input, context }) => {
			return this.service.getFormDraft(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.getFormPreview)
	async getFormPreview(@Session() session: UserSession) {
		return implement(v1.legalTemplates.getFormPreview).handler(async ({ input, context }) => {
			return this.service.getFormPreview(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.upsertFormDraft)
	async upsertFormDraft(@Session() session: UserSession) {
		return implement(v1.legalTemplates.upsertFormDraft).handler(async ({ input, context }) => {
			return this.service.upsertFormDraft(input, resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.legalTemplates.getDraft)
	async getDraft(@Session() session: UserSession) {
		return implement(v1.legalTemplates.getDraft).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.getDraft({ userId, templateId: input.templateId })
		})
	}

	@Implement(v1.legalTemplates.upsertDraft)
	async upsertDraft(@Session() session: UserSession) {
		return implement(v1.legalTemplates.upsertDraft).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.upsertDraft({
				userId,
				templateId: input.templateId,
				data: input.data,
			})
		})
	}

	@Implement(v1.legalTemplates.listSavedDocuments)
	async listSavedDocuments(@Session() session: UserSession) {
		return implement(v1.legalTemplates.listSavedDocuments).handler(async ({ context }) => {
			return this.service.listSavedDocuments({ userId: await requireEnpUserId(context, session) })
		})
	}

	@Implement(v1.legalTemplates.createSavedDocument)
	async createSavedDocument(@Session() session: UserSession) {
		return implement(v1.legalTemplates.createSavedDocument).handler(async ({ input, context }) => {
			return this.service.createSavedDocument({
				userId: await requireEnpUserId(context, session),
				input,
			})
		})
	}

	@Implement(v1.legalTemplates.updateSavedDocument)
	async updateSavedDocument(@Session() session: UserSession) {
		return implement(v1.legalTemplates.updateSavedDocument).handler(async ({ input, context }) => {
			return this.service.updateSavedDocument({
				userId: await requireEnpUserId(context, session),
				input,
			})
		})
	}

	@Implement(v1.legalTemplates.deleteSavedDocument)
	async deleteSavedDocument(@Session() session: UserSession) {
		return implement(v1.legalTemplates.deleteSavedDocument).handler(async ({ input, context }) => {
			return this.service.deleteSavedDocument({
				userId: await requireEnpUserId(context, session),
				id: input.id,
			})
		})
	}

	@Implement(v1.legalTemplates.listPersonalTemplates)
	async listPersonalTemplates(@Session() session: UserSession) {
		return implement(v1.legalTemplates.listPersonalTemplates).handler(async ({ context }) => {
			return this.personalTemplates.list({ userId: await requireEnpUserId(context, session) })
		})
	}

	@Implement(v1.legalTemplates.getPersonalTemplate)
	async getPersonalTemplate(@Session() session: UserSession) {
		return implement(v1.legalTemplates.getPersonalTemplate).handler(async ({ input, context }) => {
			return this.personalTemplates.get({
				userId: await requireEnpUserId(context, session),
				id: input.id,
			})
		})
	}

	@Implement(v1.legalTemplates.createPersonalTemplate)
	async createPersonalTemplate(@Session() session: UserSession) {
		return implement(v1.legalTemplates.createPersonalTemplate).handler(
			async ({ input, context }) => {
				return this.personalTemplates.create({
					userId: await requireEnpUserId(context, session),
					input,
				})
			}
		)
	}

	@Implement(v1.legalTemplates.createBlankPersonalTemplate)
	async createBlankPersonalTemplate(@Session() session: UserSession) {
		return implement(v1.legalTemplates.createBlankPersonalTemplate).handler(
			async ({ input, context }) => {
				return this.personalTemplates.createBlank({
					userId: await requireEnpUserId(context, session),
					input,
				})
			}
		)
	}

	@Implement(v1.legalTemplates.updatePersonalTemplate)
	async updatePersonalTemplate(@Session() session: UserSession) {
		return implement(v1.legalTemplates.updatePersonalTemplate).handler(
			async ({ input, context }) => {
				return this.personalTemplates.update({
					userId: await requireEnpUserId(context, session),
					input,
				})
			}
		)
	}

	@Implement(v1.legalTemplates.deletePersonalTemplate)
	async deletePersonalTemplate(@Session() session: UserSession) {
		return implement(v1.legalTemplates.deletePersonalTemplate).handler(
			async ({ input, context }) => {
				return this.personalTemplates.delete({
					userId: await requireEnpUserId(context, session),
					id: input.id,
				})
			}
		)
	}

	private createContext(session: UserSession): QlegalSessionContext {
		return resolveQlegalContext(undefined, session)
	}
}
