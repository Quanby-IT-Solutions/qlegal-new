import { Controller, Get, Param, ParseUUIDPipe, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { FilesService } from "./files.service"

@Controller({ path: "org-logos", version: "1" })
export class OrgLogosController {
	constructor(private readonly filesService: FilesService) {}

	@Get(":id")
	@AllowAnonymous()
	async download(
		@Param("id", new ParseUUIDPipe()) id: string,
		@Res() res: Response
	): Promise<void> {
		const { stream, contentType, contentLength } = await this.filesService.openOrgLogoStream(id)
		res.setHeader("Content-Type", contentType)
		res.setHeader("Cache-Control", "public, max-age=31536000, immutable")
		res.setHeader("X-Content-Type-Options", "nosniff")
		// SVG logos can embed script; sandbox if served as image/svg+xml.
		if (contentType.toLowerCase().includes("svg")) {
			res.setHeader("Content-Security-Policy", "sandbox")
		}
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		stream.pipe(res)
	}
}
