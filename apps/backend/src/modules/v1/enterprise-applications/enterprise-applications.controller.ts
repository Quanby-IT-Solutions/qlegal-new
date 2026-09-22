import { Controller, Get, GoneException, Param, Post, Res, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import {
	EnterpriseApplicationsService,
	LEGACY_ENTERPRISE_APPLICATION_DISABLED_MESSAGE,
} from "./enterprise-applications.service"

@Controller({ path: "enterprise-applications", version: "1" })
export class EnterpriseApplicationsUploadController {
	@Post("documents")
	@AllowAnonymous()
	async uploadDocument() {
		throw new GoneException(LEGACY_ENTERPRISE_APPLICATION_DISABLED_MESSAGE)
	}
}

@Controller()
export class EnterpriseApplicationsController {
	constructor(private readonly enterpriseApplicationsService: EnterpriseApplicationsService) {}

	@Implement(v1.enterpriseApplication.submit)
	@AllowAnonymous()
	async submitEnterpriseApplication() {
		return implement(v1.enterpriseApplication.submit).handler(async ({ input }) => {
			return this.enterpriseApplicationsService.submit(input)
		})
	}

	@Implement(v1.enterpriseApplication.getById)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin", "sales")
	async getEnterpriseApplication() {
		return implement(v1.enterpriseApplication.getById).handler(async ({ input }) => {
			return this.enterpriseApplicationsService.getById(input.id)
		})
	}
}

@Controller({ path: "enterprise-applications", version: "1" })
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin", "sales")
export class EnterpriseApplicationsDocumentDownloadController {
	constructor(private readonly enterpriseApplicationsService: EnterpriseApplicationsService) {}

	@Get(":applicationId/documents/:documentId/download")
	async download(
		@Param("applicationId") applicationId: string,
		@Param("documentId") documentId: string,
		@Res() res: Response
	) {
		const doc = await this.enterpriseApplicationsService.getDocumentContent({
			applicationId,
			documentId,
		})
		const buffer = Buffer.from(doc.contentBase64, "base64")
		const inline = String(res.req.query["inline"] ?? "") === "1"
		res.setHeader("Content-Type", doc.mimeType)
		res.setHeader(
			"Content-Disposition",
			`${inline ? "inline" : "attachment"}; filename="${doc.fileName.replace(/"/g, "")}"`
		)
		res.send(buffer)
	}
}
