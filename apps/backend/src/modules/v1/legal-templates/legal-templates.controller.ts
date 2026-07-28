import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { LegalTemplatesService } from "./legal-templates.service"

@Controller()
export class LegalTemplatesController {
	constructor(private readonly service: LegalTemplatesService) {}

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
}
