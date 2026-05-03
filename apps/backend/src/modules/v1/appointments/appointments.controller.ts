import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { AppointmentsService } from "./appointments.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
export class AppointmentsController {
	constructor(private readonly service: AppointmentsService) {}

	@AllowAnonymous()
	@Implement(v1.appointment.searchDirectory)
	async searchDirectory() {
		return implement(v1.appointment.searchDirectory).handler(async ({ input }) => {
			return this.service.searchDirectory(input)
		})
	}

	@AllowAnonymous()
	@Implement(v1.appointment.resolveBookingInvite)
	async resolveBookingInvite() {
		return implement(v1.appointment.resolveBookingInvite).handler(async ({ input }) => {
			return this.service.resolveBookingInvite(input.token)
		})
	}

	@Implement(v1.appointment.rotateBookingInvite)
	async rotateBookingInvite(@Session() session: UserSession) {
		return implement(v1.appointment.rotateBookingInvite).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			if (qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
			}
			return this.service.rotateBookingInvite(qlegal)
		})
	}

	@Implement(v1.appointment.list)
	async list(@Session() session: UserSession) {
		return implement(v1.appointment.list).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			if (qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
			}
			return this.service.list(qlegal)
		})
	}

	@Implement(v1.appointment.get)
	async get(@Session() session: UserSession) {
		return implement(v1.appointment.get).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			if (qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
			}
			return this.service.getOne(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.create)
	async create(@Session() session: UserSession) {
		return implement(v1.appointment.create).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			if (qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
			}
			return this.service.create(qlegal, input)
		})
	}

	@Implement(v1.appointment.updateStatus)
	async updateStatus(@Session() session: UserSession) {
		return implement(v1.appointment.updateStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			if (qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
			}
			return this.service.updateStatus(qlegal, input.id, input.status, input.declineReason)
		})
	}
}
