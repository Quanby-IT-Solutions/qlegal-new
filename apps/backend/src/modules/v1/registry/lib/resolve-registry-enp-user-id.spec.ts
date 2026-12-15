import { ORPCError } from "@orpc/server"

import { getAuditActingEnp } from "@/shared/audit/audit-acting-enp"

import { ENP_ONLY_MESSAGE, resolveRegistryEnpUserId } from "./resolve-registry-enp-user-id"

jest.mock("../../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanViewForEnp: jest.fn(),
}))

const { secretaryCanViewForEnp } = jest.requireMock(
	"../../secretary/lib/secretary-can-act-for-enp"
) as {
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
		secretaryCanViewForEnp.mockResolvedValue(true)
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry, "enp-1")
		).resolves.toBe("enp-1")
		expect(secretaryCanViewForEnp).toHaveBeenCalledWith("sec-1", "enp-1")
	})

	it("allows ENP secretaries for a covered ENP", async () => {
		secretaryCanViewForEnp.mockResolvedValue(true)
		await expect(
			resolveRegistryEnpUserId(session("sec-enp"), context("secretary"), registry, "enp-1")
		).resolves.toBe("enp-1")
		expect(secretaryCanViewForEnp).toHaveBeenCalledWith("sec-enp", "enp-1")
	})

	it("requires actingEnpUserId for secretaries", async () => {
		await expect(
			resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(secretaryCanViewForEnp).not.toHaveBeenCalled()
	})

	it("rejects secretaries for an uncovered ENP", async () => {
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

	describe("enpOnly (the ENP's register signature)", () => {
		it("rejects an enterprise or ENP secretary with a clear 403 and never checks coverage", async () => {
			secretaryCanViewForEnp.mockResolvedValue(true)
			const call = resolveRegistryEnpUserId(
				session("sec-1"),
				context("secretary"),
				registry,
				"enp-1",
				{ enpOnly: true }
			)
			await expect(call).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: ENP_ONLY_MESSAGE,
			})
			expect(ENP_ONLY_MESSAGE).toContain("Only the Electronic Notary Public")
			expect(secretaryCanViewForEnp).not.toHaveBeenCalled()
		})

		it("rejects a secretary even when no ENP is named", async () => {
			await expect(
				resolveRegistryEnpUserId(session("sec-1"), context("secretary"), registry, undefined, {
					enpOnly: true,
				})
			).rejects.toMatchObject({ code: "FORBIDDEN", message: ENP_ONLY_MESSAGE })
		})

		it("still lets the ENP act on their own book (flow unchanged)", async () => {
			await expect(
				resolveRegistryEnpUserId(session("enp-1"), context("enp"), registry, undefined, {
					enpOnly: true,
				})
			).resolves.toBe("enp-1")
			await expect(
				resolveRegistryEnpUserId(session("enp-1"), context("enp"), registry, "enp-1", {
					enpOnly: true,
				})
			).resolves.toBe("enp-1")
		})

		it("still rejects an ENP naming a different ENP", async () => {
			await expect(
				resolveRegistryEnpUserId(session("enp-1"), context("enp"), registry, "enp-2", {
					enpOnly: true,
				})
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		})
	})

	describe("audit: resolved acting ENP", () => {
		function ctx(role: string) {
			const request = {} as never
			return { request, context: { qlegal: { role, userId: "x" }, request } }
		}

		it("records the covered ENP the secretary was authorised for, not the caller-supplied one", async () => {
			secretaryCanViewForEnp.mockResolvedValue(true)
			const { request, context: c } = ctx("secretary")
			await resolveRegistryEnpUserId(session("sec-1"), c, registry, "  enp-1  ")
			expect(getAuditActingEnp(request)).toBe("enp-1")
		})

		it("records the ENP's own id when the ENP acts on their own book", async () => {
			const { request, context: c } = ctx("enp")
			await resolveRegistryEnpUserId(session("enp-1"), c, registry)
			expect(getAuditActingEnp(request)).toBe("enp-1")
		})

		it("records nothing when access is refused", async () => {
			secretaryCanViewForEnp.mockResolvedValue(false)
			const { request, context: c } = ctx("secretary")
			await expect(
				resolveRegistryEnpUserId(session("sec-1"), c, registry, "enp-x")
			).rejects.toMatchObject({ code: "FORBIDDEN" })
			expect(getAuditActingEnp(request)).toBeUndefined()
		})
	})
})
