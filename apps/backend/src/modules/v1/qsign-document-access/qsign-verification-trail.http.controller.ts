import {
	BadRequestException,
	Controller,
	Get,
	Header,
	Param,
	Query,
	Req,
	Res,
} from "@nestjs/common"
import type { Request, Response } from "express"

import {
	VerificationTrailQuerySchema,
	type VerificationTrailExport,
	type VerificationTrailPage,
	type VerificationTrailQuery,
} from "@repo/contracts"

import { QsignVerificationTrailService } from "./qsign-verification-trail.service"

function parseQuery(raw: unknown): VerificationTrailQuery {
	const parsed = VerificationTrailQuerySchema.safeParse(raw)
	if (!parsed.success) throw new BadRequestException("Check the activity and date filters.")
	return parsed.data
}

/**
 * A sealed document's verification trail. Signed-in only (no `@AllowAnonymous`); the
 * service limits viewing to the principal(s) and the ENP, and exporting to the ENP.
 */
@Controller({ path: "document-verification", version: "1" })
export class QsignVerificationTrailHttpController {
	constructor(private readonly service: QsignVerificationTrailService) {}

	@Get(":code/trail")
	@Header("Cache-Control", "private, no-store")
	page(
		@Param("code") code: string,
		@Query() query: Record<string, unknown>,
		@Req() req: Request
	): Promise<VerificationTrailPage> {
		return this.service.page(code, parseQuery(query), req)
	}

	/** `?format=csv` (download, default) or `?format=json` (print view). Logged as an export. */
	@Get(":code/trail/export")
	async export(
		@Param("code") code: string,
		@Query() query: Record<string, unknown>,
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	): Promise<VerificationTrailExport | string> {
		const { format, ...filters } = query
		const asJson = format === "json"
		const { data, csv } = await this.service.export(
			code,
			parseQuery(filters),
			req,
			asJson ? "print" : "csv"
		)
		res.setHeader("Cache-Control", "private, no-store")
		if (asJson) return data
		const day = data.exportedAt.slice(0, 10).replace(/-/g, "")
		res.setHeader("Content-Type", "text/csv; charset=utf-8")
		res.setHeader(
			"Content-Disposition",
			`attachment; filename="verification-trail-${data.document.verificationCode}-${day}.csv"`
		)
		return csv ?? ""
	}
}
