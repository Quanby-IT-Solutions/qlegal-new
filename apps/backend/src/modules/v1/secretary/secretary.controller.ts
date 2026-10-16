import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import type { Request } from "express"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { AppointmentsService } from "../appointments/appointments.service"
import { getSecretaryKind } from "./lib/secretary-can-act-for-enp"
import { SecretaryService } from "./secretary.service"

function secretaryUserId(req: Request): string {
	const userId = req.qlegalSessionContext?.userId
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

async function requireEnpSecretary(req: Request): Promise<string> {
	const userId = secretaryUserId(req)
	if ((await getSecretaryKind(userId)) !== "enp") {
		throw new ORPCError("FORBIDDEN", {
			message: "Enterprise Secretaries have view-only access to appointments and reviews.",
		})
	}
	return userId
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("secretary")
export class SecretaryController {
	constructor(
		private readonly service: SecretaryService,
		private readonly appointmentsService: AppointmentsService
	) {}

	@Implement(v1.secretary.assignedEnps)
	async assignedEnps(@Req() req: Request) {
		return implement(v1.secretary.assignedEnps).handler(async () => {
			return this.service.listAssignedEnps(secretaryUserId(req))
		})
	}

	@Implement(v1.secretary.overview)
	async overview(@Req() req: Request) {
		return implement(v1.secretary.overview).handler(async ({ input }) => {
			return this.service.getOverview(secretaryUserId(req), input)
		})
	}

	@Implement(v1.secretary.appointments)
	async appointments(@Req() req: Request) {
		return implement(v1.secretary.appointments).handler(async ({ input }) => {
			return this.service.listAppointments(secretaryUserId(req), input)
		})
	}

	@Implement(v1.secretary.cancelledAppointments)
	async cancelledAppointments(@Req() req: Request) {
		return implement(v1.secretary.cancelledAppointments).handler(async ({ input }) => {
			return this.service.listCancelledAppointments(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.appointmentReassignments)
	async appointmentReassignments(@Req() req: Request) {
		return implement(v1.secretary.appointmentReassignments).handler(async ({ input }) => {
			return this.service.listAppointmentReassignments(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.reassignmentCandidates)
	async reassignmentCandidates(@Req() req: Request) {
		return implement(v1.secretary.reassignmentCandidates).handler(async ({ input }) => {
			return this.service.listReassignmentCandidates(
				await requireEnpSecretary(req),
				input.appointmentId
			)
		})
	}

	@Implement(v1.secretary.createReassignmentProposal)
	async createReassignmentProposal(@Req() req: Request) {
		return implement(v1.secretary.createReassignmentProposal).handler(async ({ input }) => {
			return this.service.createReassignmentProposal(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.finalizeCancellation)
	async finalizeCancellation(@Req() req: Request) {
		return implement(v1.secretary.finalizeCancellation).handler(async ({ input }) => {
			await requireEnpSecretary(req)
			return this.appointmentsService.finalizeSecretaryCancellation(
				req.qlegalSessionContext ?? null,
				input
			)
		})
	}

	@Implement(v1.secretary.firmClients)
	async firmClients(@Req() req: Request) {
		return implement(v1.secretary.firmClients).handler(async ({ input }) => {
			return this.service.listFirmClients(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.documentReviews)
	async documentReviews(@Req() req: Request) {
		return implement(v1.secretary.documentReviews).handler(async ({ input }) => {
			return this.service.listDocumentReviews(secretaryUserId(req), input)
		})
	}

	@Implement(v1.secretary.createDocumentReview)
	async createDocumentReview(@Req() req: Request) {
		return implement(v1.secretary.createDocumentReview).handler(async ({ input }) => {
			return this.service.createDocumentReview(
				req.qlegalSessionContext ?? null,
				await requireEnpSecretary(req),
				input
			)
		})
	}

	@Implement(v1.secretary.quicksignProjects)
	async quicksignProjects(@Req() req: Request) {
		return implement(v1.secretary.quicksignProjects).handler(async ({ input }) => {
			return this.service.listQuicksignProjects(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.enbAccessRequests)
	async enbAccessRequests(@Req() req: Request) {
		return implement(v1.secretary.enbAccessRequests).handler(async ({ input }) => {
			return this.service.listEnbAccessRequests(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.registryActs)
	async registryActs(@Req() req: Request) {
		return implement(v1.secretary.registryActs).handler(async ({ input }) => {
			return this.service.listRegistryActs(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.reports)
	async reports(@Req() req: Request) {
		return implement(v1.secretary.reports).handler(async ({ input }) => {
			return this.service.getReports(await requireEnpSecretary(req), input)
		})
	}

	@Implement(v1.secretary.enpAvailability)
	async enpAvailability(@Req() req: Request) {
		return implement(v1.secretary.enpAvailability).handler(async ({ input }) => {
			return this.service.getEnpAvailability(secretaryUserId(req), input)
		})
	}

	@Implement(v1.secretary.updateEnpAvailability)
	async updateEnpAvailability(@Req() req: Request) {
		return implement(v1.secretary.updateEnpAvailability).handler(async ({ input }) => {
			return this.service.updateEnpAvailability(secretaryUserId(req), input)
		})
	}
}
