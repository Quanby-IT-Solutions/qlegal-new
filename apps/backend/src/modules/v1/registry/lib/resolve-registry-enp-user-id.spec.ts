import { ORPCError } from "@orpc/server"

import { resolveRegistryEnpUserId } from "./resolve-registry-enp-user-id"

jest.mock("../../secretary/lib/secretary-can-act-for-enp", () => ({
	getSecretaryKind: jest.fn(),
	secretaryCanViewForEnp: jest.fn(),
}))

const {
	getSecretaryKind,
	secretaryCanViewForEnp,
} = jest.requireMock("../../secretary/lib/secretary-can-act-for-enp") as {
	getSecretaryKind: jest.Mock
	secretaryCanViewForEnp: jest.Mock
}

function session(userId: string) {
	return { user: { id: userId } } as never
}

function context(role: string | null) {
	return { qlegal: role ? { role, userId: "x" } : null }
}

const registry = {
	userHasEnpProfile: jest.fn(),
}

describe("resolveRegistryEnpUserId", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		registry.userHasEnpProfile.mockResolvedValue(false)
	})

	it("returns the session user for ENPs", async () => {
		await expect(
			resolveRegistryEnpUserId(session("enp-1"), context("enp"), registry)
		).resolves.toBe("enp-1")
	})

	it("rejects ENPs acting as another ENP", async () => {
		await expect(
			resolveRegistryEnpUserId(session("enp-1"), context("enp"), registry, "enp-2")
		).rejects.toMatchObject({ code: "FORBIDDEN" } satisfies Partial<ORPCError<string, unknown>>)
	})

	it("allows enterprise secretaries for a covered ENP", async () => {
		getSecretaryKind.mockResolvedValue("enterprise")
		secretaryCanViewForEnp.mockResolvedValue(true)
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry, "enp-1")
		).resolves.toBe("enp-1")
		expect(secretaryCanViewForEnp).toHaveBeenCalledWith("sec-1", "enp-1")
	})

	it("requires actingEnpUserId for secretaries", async () => {
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("rejects ENP secretaries from operating the registry book", async () => {
		getSecretaryKind.mockResolvedValue("enp")
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry, "enp-1")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(secretaryCanViewForEnp).not.toHaveBeenCalled()
	})

	it("rejects enterprise secretaries for an uncovered ENP", async () => {
		getSecretaryKind.mockResolvedValue("enterprise")
		secretaryCanViewForEnp.mockResolvedValue(false)
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry, "enp-x")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("rejects clients and admins", async () => {
		await expect(
			resolveRegistryEnpUserId(session("c-1"), context("client"), registry)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			resolveRegistryEnpUserId(session("a-1"), context("admin"), registry)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("falls back to enp_profiles when role is missing", async () => {
		registry.userHasEnpProfile.mockResolvedValue(true)
		await expect(
			resolveRegistryEnpUserId(session("enp-legacy"), context(null), registry)
		).resolves.toBe("enp-legacy")
	})
})
