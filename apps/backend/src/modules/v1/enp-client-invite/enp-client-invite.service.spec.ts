import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common"

import { newFirmClientInviteToken } from "@/modules/v1/firm-client-invite/lib/invite-token"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { EnpClientInviteService } from "./enp-client-invite.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3000",
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForEnpUser: jest.fn(),
}))

jest.mock("@/modules/v1/firm-client-invite/lib/invite-token", () => ({
	newFirmClientInviteToken: jest.fn(),
}))

import { db } from "@/common/database/database.client"

const firmSubOrgIdForEnpUserMock = firmSubOrgIdForEnpUser as jest.MockedFunction<
	typeof firmSubOrgIdForEnpUser
>
const newFirmClientInviteTokenMock = newFirmClientInviteToken as jest.MockedFunction<
	typeof newFirmClientInviteToken
>

function mockSelectResult(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where, innerJoin: jest.fn().mockReturnValue({ where }) })
	;(db.select as jest.Mock).mockReturnValue({ from })
	return { where, limit }
}

describe("EnpClientInviteService.ensureJoinLink", () => {
	const service = new EnpClientInviteService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects firm ENPs", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		await expect(
			service.ensureJoinLink({ userId: "enp-1", role: "enp", subOrgIds: [] } as never)
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("rejects uncertified independent ENPs", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		mockSelectResult([
			{
				clientJoinToken: null,
				certificateStatus: "pending",
				prefix: "Atty.",
				firstName: "Ada",
				lastName: "Lovelace",
			},
		])
		await expect(
			service.ensureJoinLink({ userId: "enp-1", role: "enp", subOrgIds: [] } as never)
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("creates a /join/enp link for certified independents", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		mockSelectResult([
			{
				clientJoinToken: null,
				certificateStatus: "certified",
				prefix: "Atty.",
				firstName: "Ada",
				lastName: "Lovelace",
			},
		])
		newFirmClientInviteTokenMock.mockReturnValue({
			token: "solo-token-12345678",
			tokenHash: "hash",
		})
		const set = jest.fn().mockReturnValue({
			where: jest.fn().mockResolvedValue(undefined),
		})
		;(db.update as jest.Mock).mockReturnValue({ set })

		const result = await service.ensureJoinLink({
			userId: "enp-1",
			role: "enp",
			subOrgIds: [],
		} as never)

		expect(result).toEqual({
			inviteUrl: "http://localhost:3000/join/enp/solo-token-12345678",
			enpDisplayName: "Atty. Ada Lovelace",
		})
	})
})

describe("EnpClientInviteService.resolve", () => {
	const service = new EnpClientInviteService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects firm ENP tokens", async () => {
		mockSelectResult([
			{
				userId: "enp-1",
				certificateStatus: "certified",
				prefix: null,
				firstName: "Ada",
				lastName: "Lovelace",
				image: null,
			},
		])
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		await expect(service.resolve("token-abcdefgh")).rejects.toBeInstanceOf(NotFoundException)
	})
})
