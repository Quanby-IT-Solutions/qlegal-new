import { ForbiddenException, NotFoundException } from "@nestjs/common"

// ---- DB + env mocks (module-level, before importing service) ----
const mockDb = {
	select: jest.fn(),
	insert: jest.fn(),
}

jest.mock("@repo/db/schema", () => ({
	__esModule: true,
	appointments: { id: "appointments.id", enpUserId: "appointments.enpUserId" },
	enpProfiles: { userId: "enpProfiles.userId" },
	registryActs: { id: "registryActs.id", createdAt: "registryActs.createdAt" },
	// The service imports many schema exports; most tests do not exercise them.
	appointmentDocuments: {},
	clientProfiles: {},
	fileObjects: {},
	meetingSignatureRequests: {},
	quicksignProjects: {},
	quicksignSigners: {},
	users: {},
}))

jest.mock("@/services/doconchain/doconchain-adapter.service", () => ({
	__esModule: true,
	DoconchainAdapterService: class DoconchainAdapterService {},
	isDoconchainProjectCompleted: jest.fn(() => false),
}))

jest.mock("@/services/sc-registry/sc-registry-adapter.service", () => ({
	__esModule: true,
	ScRegistryAdapterService: class ScRegistryAdapterService {},
}))

jest.mock("@/services/sc-registry/supreme-court-client", () => ({
	__esModule: true,
	defaultScAddress: jest.fn(() => ({})),
}))

jest.mock("@/common/database/database.client", () => ({
	db: mockDb,
}))

jest.mock("@/config/env.config", () => ({
	env: {
		SUPREME_COURT_NFN: "",
	},
}))

import { RegistryService } from "./registry.service"

describe("RegistryService", () => {
	const scRegistry = {
		isConfigured: jest.fn(() => false),
		submitAct: jest.fn(),
	}
	const dc = {
		getAccessToken: jest.fn(),
	}

	let service: RegistryService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new RegistryService(scRegistry as never, dc as never)
	})

	describe("userHasEnpProfile", () => {
		it("returns true when the ENP profile exists", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ userId: "u1" }],
					}),
				}),
			})

			await expect(service.userHasEnpProfile("u1")).resolves.toBe(true)
		})

		it("returns false when the ENP profile does not exist", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [undefined],
					}),
				}),
			})

			await expect(service.userHasEnpProfile("u1")).resolves.toBe(false)
		})
	})

	describe("create", () => {
		it("throws when insert returns no row", async () => {
			// nextActNumber() count query
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: async () => [{ c: 0 }],
				}),
			})

			const returningFn = jest.fn(async () => [])
			const valuesFn = jest.fn(() => ({ returning: returningFn }))
			mockDb.insert.mockReturnValueOnce({ values: valuesFn })

			await expect(
				service.create("enp-1", {
					actType: "oath",
					title: "Doc",
					parties: [{ name: "A", role: "Principal" }],
					executedAt: new Date().toISOString(),
					documentUrl: undefined,
				})
			).rejects.toBeInstanceOf(NotFoundException)
		})
	})

	describe("finalizeSessionDraft", () => {
		it("rejects when appointment belongs to another notary", async () => {
			// resolveAppointmentId() loads appointment and checks ownership
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ id: "apt-1", enpUserId: "other-enp" }],
					}),
				}),
			})

			await expect(
				service.finalizeSessionDraft("enp-1", {
					appointmentId: "apt-1",
					draft: {
						documentTitle: "Doc",
						notarizationType: "Jurat",
						parties: "A (Principal)",
						bookNo: "1",
						pageNo: "1",
						fee: "500",
						description: "",
					},
				} as never)
			).rejects.toBeInstanceOf(ForbiddenException)
		})
	})
})

