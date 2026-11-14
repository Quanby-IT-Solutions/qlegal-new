import { ORPCError } from "@orpc/server"

import { assertUploadLocationVerified } from "../sessions/lib/upload-location-guard"
import { EnterpriseIntakeService } from "./enterprise-intake.service"
import { resolveDesignatedEnp } from "./lib/resolve-enp"

const order: string[] = []

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: { NODE_ENV: "test" }, publicAppUrl: () => "http://x" }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			throw new Error("db.select must not run in these tests")
		}),
		insert: jest.fn(() => {
			throw new Error("db.insert must not run before the location guard passes")
		}),
		update: jest.fn(() => {
			throw new Error("db.update must not run before the location guard passes")
		}),
		delete: jest.fn(() => {
			throw new Error("db.delete must not run before the location guard passes")
		}),
	},
}))

class PastGuard extends Error {}

jest.mock("../sessions/lib/upload-location-guard", () => ({
	assertUploadLocationVerified: jest.fn(),
}))
jest.mock("./lib/resolve-enp", () => ({
	assertCertifiedEnpInSubOrg: jest.fn(),
	resolveDesignatedEnp: jest.fn(async () => {
		order.push("resolve-enp")
		throw new PastGuard("past guard")
	}),
}))
jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	loadFirmBranding: jest.fn(async () => ({ name: "Firm" })),
}))

const guard = assertUploadLocationVerified as jest.Mock
const resolveEnp = resolveDesignatedEnp as jest.Mock

const ctx = { userId: "client-1" } as never
const input = { token: "tok", formValues: {} } as never

function service(existing: unknown) {
	const instance = Object.create(EnterpriseIntakeService.prototype) as Record<string, unknown>
	instance.resolveActiveToken = jest.fn(async () => ({
		tokenRow: { id: "t1", subOrgId: "org-1" },
		workflow: { fieldsJson: [] },
	}))
	instance.findReusableInProgressSubmission = jest.fn(async () => existing)
	instance.enpDisplayNames = jest.fn(async () => new Map())
	return instance as unknown as EnterpriseIntakeService
}

describe("EnterpriseIntakeService.submit upload location pre-flight (AC-53/54/57)", () => {
	beforeEach(() => {
		order.length = 0
		guard.mockReset()
		resolveEnp.mockClear()
	})

	it("rejects before any side effect when the guard rejects", async () => {
		const rejection = new ORPCError("FORBIDDEN", {
			message: "verify",
			data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" },
		})
		guard.mockRejectedValueOnce(rejection)
		await expect(service(null).submit(input, ctx)).rejects.toBe(rejection)
		expect(guard).toHaveBeenCalledWith({
			userId: "client-1",
			appointmentPurpose: "notarization",
			caller: "enterprise_intake",
		})
		expect(resolveEnp).not.toHaveBeenCalled()
	})

	it("proceeds past the guard when it passes, and passes no bypass", async () => {
		guard.mockResolvedValueOnce(undefined)
		await expect(service(null).submit(input, ctx)).rejects.toBeInstanceOf(PastGuard)
		expect(guard).toHaveBeenCalledTimes(1)
		expect(Object.keys(guard.mock.calls[0][0]).sort()).toEqual([
			"appointmentPurpose",
			"caller",
			"userId",
		])
	})

	it("does not run the guard on the reuse-existing-assigned early return", async () => {
		const result = await service({
			id: "s1",
			status: "assigned",
			documentReviewRequestId: "r1",
			assignedEnpUserId: null,
		}).submit(input, ctx)
		expect(result).toMatchObject({ submissionId: "s1", status: "assigned" })
		expect(guard).not.toHaveBeenCalled()
	})

	it("requires authentication before anything else", async () => {
		await expect(service(null).submit(input, null)).rejects.toMatchObject({ code: "UNAUTHORIZED" })
		expect(guard).not.toHaveBeenCalled()
	})
})
