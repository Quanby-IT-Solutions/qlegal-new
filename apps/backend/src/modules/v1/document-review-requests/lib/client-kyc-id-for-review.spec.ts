import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	firmSubOrgIdForClientUser,
	firmSubOrgIdForEnpUser,
} from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	assertEnpCanViewClientKycForReview,
	emptyClientKycIdPayload,
} from "./client-kyc-id-for-review"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForClientUser: jest.fn(async () => null),
	firmSubOrgIdForEnpUser: jest.fn(async () => null),
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => false),
}))

describe("assertEnpCanViewClientKycForReview", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		;(firmSubOrgIdForEnpUser as jest.Mock).mockResolvedValue(null)
		;(firmSubOrgIdForClientUser as jest.Mock).mockResolvedValue(null)
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(false)
	})

	it("allows the assigned ENP", async () => {
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "enp-1", activeContext: "personal" },
				{ clientUserId: "client-1", enpUserId: "enp-1", status: "pending" },
				async () => false
			)
		).resolves.toBeUndefined()
	})

	it("forbids an unrelated ENP on an assigned review", async () => {
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "enp-other", activeContext: "personal" },
				{ clientUserId: "client-1", enpUserId: "enp-1", status: "pending" },
				async () => true
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("allows a certified independent ENP for an open pool upload", async () => {
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "enp-pool", activeContext: "personal" },
				{ clientUserId: "client-1", enpUserId: null, status: "open" },
				async () => true
			)
		).resolves.toBeUndefined()
	})

	it("forbids firm-context ENPs from open pool KYC access", async () => {
		;(firmSubOrgIdForEnpUser as jest.Mock).mockResolvedValue("firm-1")
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "enp-firm", activeContext: "firm" },
				{ clientUserId: "client-1", enpUserId: null, status: "open" },
				async () => true
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("allows firm-member ENPs in personal context for open pool KYC", async () => {
		;(firmSubOrgIdForEnpUser as jest.Mock).mockResolvedValue("firm-1")
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "enp-firm", activeContext: "personal" },
				{ clientUserId: "client-1", enpUserId: null, status: "open" },
				async () => true
			)
		).resolves.toBeUndefined()
	})

	it("forbids the client principal", async () => {
		await expect(
			assertEnpCanViewClientKycForReview(
				{ userId: "client-1", activeContext: "personal" },
				{ clientUserId: "client-1", enpUserId: "enp-1", status: "pending" },
				async () => false
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})
})

describe("emptyClientKycIdPayload", () => {
	it("returns null images for missing KYC artifacts", () => {
		expect(emptyClientKycIdPayload("Maya Cruz", "  PhilID  ")).toEqual({
			clientName: "Maya Cruz",
			governmentIdType: "PhilID",
			front: null,
			back: null,
		})
	})
})
