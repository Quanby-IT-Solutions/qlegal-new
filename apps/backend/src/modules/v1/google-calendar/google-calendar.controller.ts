import { Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { v1 } from "@/config/api-versions.config"
import { publicAppUrl } from "@/config/env.config"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { GoogleCalendarService } from "./google-calendar.service"

function userId(req: Request): string {
	const value = req.qlegalSessionContext?.userId
	if (!value) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return value
}

@Controller()
@UseGuards(QlegalSessionGuard)
export class GoogleCalendarController {
	constructor(private readonly service: GoogleCalendarService) {}

	@Implement(v1.googleCalendar.status)
	async status(@Req() req: Request) {
		return implement(v1.googleCalendar.status).handler(async () =>
			this.service.getStatus(userId(req))
		)
	}

	@Implement(v1.googleCalendar.calendars)
	async calendars(@Req() req: Request) {
		return implement(v1.googleCalendar.calendars).handler(async () =>
			this.service.listCalendars(userId(req))
		)
	}

	@Implement(v1.googleCalendar.selectCalendar)
	async selectCalendar(@Req() req: Request) {
		return implement(v1.googleCalendar.selectCalendar).handler(async ({ input }) =>
			this.service.selectCalendar(userId(req), input.calendarId)
		)
	}

	@Implement(v1.googleCalendar.disconnect)
	async disconnect(@Req() req: Request) {
		return implement(v1.googleCalendar.disconnect).handler(async () =>
			this.service.disconnect(userId(req))
		)
	}

	@Implement(v1.googleCalendar.availability)
	async availability(@Req() req: Request) {
		return implement(v1.googleCalendar.availability).handler(async ({ input }) => {
			const context = req.qlegalSessionContext
			if (!context) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.availability(context, input)
		})
	}
}

@Controller({ path: "integrations/google-calendar", version: "1" })
export class GoogleCalendarOAuthController {
	constructor(private readonly service: GoogleCalendarService) {}

	@Get("connect")
	@UseGuards(QlegalSessionGuard)
	async connect(@Req() req: Request, @Res() res: Response): Promise<void> {
		const id = userId(req)
		const url = await this.service.beginAuthorization(
			id,
			typeof req.query.returnPath === "string" ? req.query.returnPath : undefined
		)
		res.redirect(url)
	}

	@Get("callback")
	@AllowAnonymous()
	async callback(@Req() req: Request, @Res() res: Response): Promise<void> {
		const state = typeof req.query.state === "string" ? req.query.state : ""
		const code = typeof req.query.code === "string" ? req.query.code : ""
		if (!state || !code) {
			res.redirect(`${publicAppUrl()}/settings?googleCalendar=error`)
			return
		}
		const destination = await this.service.completeAuthorization(state, code)
		res.redirect(destination)
	}
}
