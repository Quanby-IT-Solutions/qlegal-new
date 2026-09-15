import { Body, Controller, Post, Req, Res, UseGuards } from "@nestjs/common"
import type { Request, Response } from "express"
import { z } from "zod"

import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { ContractCopilotService } from "./contract-copilot.service"

const CreateStreamBodySchema = z.object({ message: z.string().min(1) })

@Controller({ path: "contract-copilot", version: "1" })
@UseGuards(QlegalSessionGuard)
export class ContractCopilotStreamController {
	constructor(private readonly service: ContractCopilotService) {}

	@Post("create-stream")
	async createStream(
		@Req() req: Request,
		@Res() res: Response,
		@Body() body: unknown
	): Promise<void> {
		const parsed = CreateStreamBodySchema.safeParse(body)
		if (!parsed.success) {
			res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" })
			return
		}

		const context = {
			userId: req.qlegalSessionContext!.userId,
			subOrgId: req.qlegalSessionContext?.subOrgIds?.[0],
		}

		res.setHeader("Content-Type", "text/event-stream")
		res.setHeader("Cache-Control", "no-cache, no-transform")
		res.setHeader("Connection", "keep-alive")
		res.setHeader("X-Accel-Buffering", "no")
		res.flushHeaders()

		const send = (data: object): void => {
			res.write(`data: ${JSON.stringify(data)}\n\n`)
		}

		try {
			for await (const event of this.service.createStream(context, parsed.data.message)) {
				if (res.writableEnded) break
				send(event)
			}
		} catch (error) {
			if (!res.writableEnded) {
				send({ type: "error", message: error instanceof Error ? error.message : "Stream failed" })
			}
		} finally {
			if (!res.writableEnded) res.end()
		}
	}
}
