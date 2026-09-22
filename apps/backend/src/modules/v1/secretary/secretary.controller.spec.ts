import { ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"

import { RoleGuard } from "@/shared/guards/role.guard"

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn().mockReturnValue({
			values: jest.fn().mockResolvedValue(undefined),
		}),
	},
}))

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(_code: string, options?: { message?: string }) {
			super(options?.message)
		}
	},
	implement: () => ({ handler: jest.fn() }),
}))

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		secretary: {
			assignedEnps: {},
			overview: {},
			appointments: {},
			cancelledAppointments: {},
			appointmentReassignments: {},
			reassignmentCandidates: {},
			createReassignmentProposal: {},
			finalizeCancellation: {},
			documentReviews: {},
			createDocumentReview: {},
			quicksignProjects: {},
			enbAccessRequests: {},
			registryActs: {},
			reports: {},
			firmClients: {},
		},
	},
}))

jest.mock("../appointments/appointments.service", () => ({
	AppointmentsService: class AppointmentsService {},
}))

/** Avoid loading secretary.service → document-review-requests → @repo/contracts (ESM). */
jest.mock("./secretary.service", () => ({
	SecretaryService: class SecretaryService {},
}))

const { SecretaryController } =
	require("./secretary.controller") as typeof import("./secretary.controller")

describe("SecretaryController security contract", () => {
	it("rejects non-secretary session roles through RoleGuard", async () => {
		const reflector = new Reflector()
		const guard = new RoleGuard(reflector)
		const handler = SecretaryController.prototype.overview
		const context = {
			getHandler: () => handler,
			getClass: () => SecretaryController,
			switchToHttp: () => ({
				getRequest: () => ({
					method: "GET",
					url: "/api/v1/secretary/overview",
					qlegalSessionContext: {
						userId: "client-1",
						sessionId: "session-1",
						role: "client",
						subOrgIds: [],
						complianceAuditAccess: false,
						activeContext: "personal" as const,
						activeSubOrgId: null,
						availableContexts: { personal: true, firm: null },
					},
				}),
			}),
		}

		await expect(guard.canActivate(context as never)).rejects.toThrow(ForbiddenException)
	})
})
