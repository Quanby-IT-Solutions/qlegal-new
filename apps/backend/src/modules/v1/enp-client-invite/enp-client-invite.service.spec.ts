import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import { newFirmClientInviteToken } from "@/modules/v1/firm-client-invite/lib/invite-token"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { EnpClientInviteService } from "./enp-client-invite.service"
import { ensureEnpClientDirectoryMembership } from "./lib/enp-client-directory.js"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	notarioPhAppUrl: () => "https://notario.ph",
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForEnpUser: jest.fn(),
}))

jest.mock("@/modules/v1/firm-client-invite/lib/invite-token", () => ({
	newFirmClientInviteToken: jest.fn(),
}))

jest.mock("./lib/enp-client-directory.js", () => ({
	ensureEnpClientDirectoryMembership: jest.fn(),
}))

const ensureDirectoryMock = ensureEnpClientDirectoryMembership as jest.MockedFunction<
	typeof ensureEnpClientDirectoryMembership
>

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
			inviteUrl: "https://notario.ph/join/enp/solo-token-12345678",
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
				personalClientJoinToken: null,
			},
		])
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		await expect(service.resolve("token-abcdefgh")).rejects.toBeInstanceOf(NotFoundException)
	})
})

describe("EnpClientInviteService.accept", () => {
	const service = new EnpClientInviteService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("adds the signed-in client to the ENP directory", async () => {
		mockSelectResult([
			{
				userId: "enp-1",
				certificateStatus: "certified",
				prefix: "Atty.",
				firstName: "Ada",
				lastName: "Lovelace",
				image: null,
				personalClientJoinToken: null,
			},
		])
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		ensureDirectoryMock.mockResolvedValue({ inserted: true })

		await expect(
			service.accept({ userId: "client-1", role: "client", subOrgIds: [] } as never, "token-abcdefgh")
		).resolves.toEqual({
			enpId: "enp-1",
			enpDisplayName: "Atty. Ada Lovelace",
			alreadyJoined: false,
		})
		expect(ensureDirectoryMock).toHaveBeenCalledWith({
			enpUserId: "enp-1",
			clientUserId: "client-1",
		})
	})

	it("rejects joining your own directory", async () => {
		mockSelectResult([
			{
				userId: "enp-1",
				certificateStatus: "certified",
				prefix: null,
				firstName: "Ada",
				lastName: "Lovelace",
				image: null,
				personalClientJoinToken: null,
			},
		])
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)

		await expect(
			service.accept({ userId: "enp-1", role: "enp", subOrgIds: [] } as never, "token-abcdefgh")
		).rejects.toBeInstanceOf(BadRequestException)
		expect(ensureDirectoryMock).not.toHaveBeenCalled()
	})
})
