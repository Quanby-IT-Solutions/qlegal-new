import {
	BadGatewayException,
	Controller,
	Get,
	HttpException,
	Logger,
	Param,
	Req,
	Res,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import type { Request, Response } from "express"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { IntegrationService } from "./integration.service"

function orpcErrorToHttpException(error: InstanceType<typeof ORPCError>): HttpException {
	const status =
		error.code === "BAD_REQUEST"
			? 400
			: error.code === "UNAUTHORIZED"
				? 401
				: error.code === "FORBIDDEN"
					? 403
					: error.code === "NOT_FOUND"
						? 404
						: error.code === "BAD_GATEWAY"
							? 502
							: error.code === "TOO_MANY_REQUESTS"
								? 429
								: 500
	return new HttpException({ message: error.message, statusCode: status }, status)
}

@Controller({ path: "integration/lms/training/certificate", version: "1" })
@UseGuards(QlegalSessionGuard)
export class LmsCertificateDownloadController {
	private readonly log = new Logger(LmsCertificateDownloadController.name)

	constructor(private readonly integration: IntegrationService) {}

	@Get("download")
	@UseInterceptors(SessionContextInterceptor)
	async downloadCertificate(@Req() req: Request, @Res() res: Response): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		const userId = req.qlegalSessionContext?.userId
		if (!userId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}
		try {
			await this.integration.streamCertificateDownload(userId, res, { download })
		} catch (err) {
			if (res.headersSent) {
				this.log.error(
					`Certificate download failed after response started user=${userId}: ${err instanceof Error ? err.message : String(err)}`
				)
				return
			}
			if (err instanceof HttpException) {
				throw err
			}
			if (err instanceof ORPCError) {
				throw orpcErrorToHttpException(err)
			}
			this.log.error(
				`Certificate download failed user=${userId}: ${err instanceof Error ? err.message : String(err)}`
			)
			throw new BadGatewayException(
				err instanceof Error ? err.message : "Could not download QLearn certificate"
			)
		}
	}

	@Get("admin/:userId/download")
	@UseInterceptors(SessionContextInterceptor)
	@UseGuards(RoleGuard)
	@Roles("admin", "super_admin")
	async downloadCertificateForAdmin(
		@Param("userId") userId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.integration.streamCertificateDownload(userId, res, { download })
		} catch (err) {
			if (res.headersSent) {
				this.log.error(
					`Admin certificate download failed after response started user=${userId}: ${err instanceof Error ? err.message : String(err)}`
				)
				return
			}
			if (err instanceof HttpException) {
				throw err
			}
			if (err instanceof ORPCError) {
				throw orpcErrorToHttpException(err)
			}
			this.log.error(
				`Admin certificate download failed user=${userId}: ${err instanceof Error ? err.message : String(err)}`
			)
			throw new BadGatewayException(
				err instanceof Error ? err.message : "Could not download QLearn certificate"
			)
		}
	}
}
