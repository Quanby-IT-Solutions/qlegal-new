import { BadRequestException, Body, Controller, Get, Header, Param, Put, Req } from "@nestjs/common"
import type { Request } from "express"

import { UpdateVerifierViewSettingInputSchema, type VerifierViewSetting } from "@repo/contracts"

import type { QsignDocumentAccessChannel } from "./lib/record-qsign-document-access"
import { QsignDocumentViewSettingService } from "./qsign-document-view-setting.service"

/**
 * "Who can view the full document" for a sealed qsign document. Signed-in only (no
 * `@AllowAnonymous`); the service further limits it to the principal(s) and the ENP.
 */
@Controller({ path: "document-verification", version: "1" })
export class QsignDocumentViewSettingHttpController {
	constructor(private readonly service: QsignDocumentViewSettingService) {}

	@Get(":code/view-setting")
	@Header("Cache-Control", "private, no-store")
	get(@Param("code") code: string, @Req() req: Request): Promise<VerifierViewSetting> {
		return this.service.get(code, req)
	}

	@Put(":code/view-setting")
	@Header("Cache-Control", "private, no-store")
	update(
		@Param("code") code: string,
		@Body() body: unknown,
		@Req() req: Request
	): Promise<VerifierViewSetting> {
		const parsed = UpdateVerifierViewSettingInputSchema.safeParse(body)
		if (!parsed.success) throw new BadRequestException("Choose always, 24 hours, 1 week or off.")
		const channel: QsignDocumentAccessChannel = req.query["via"] === "enb" ? "enb" : "dashboard"
		return this.service.update(code, parsed.data.mode, req, channel)
	}
}
