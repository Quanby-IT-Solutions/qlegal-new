import { RoomServiceClient } from "livekit-server-sdk"

import { env } from "@/config/env.config"

import { LiveKitTokenService } from "./livekit-token.service"

const mutableEnv = env as {
	LOAD_TEST_MODE: string | undefined
	LIVEKIT_API_KEY: string | undefined
	LIVEKIT_API_SECRET: string | undefined
	LIVEKIT_URL: string | undefined
}

jest.mock("@/config/env.config", () => ({
	env: {
		LOAD_TEST_MODE: "false",
		LIVEKIT_API_KEY: undefined,
		LIVEKIT_API_SECRET: undefined,
		LIVEKIT_URL: undefined,
	},
}))

describe("LiveKitTokenService", () => {
	const service = new LiveKitTokenService()

	beforeEach(() => {
		mutableEnv.LOAD_TEST_MODE = "false"
		mutableEnv.LIVEKIT_API_KEY = undefined
		mutableEnv.LIVEKIT_API_SECRET = undefined
		mutableEnv.LIVEKIT_URL = undefined
	})

	it("returns deterministic mock tokens in load-test mode", async () => {
		mutableEnv.LOAD_TEST_MODE = "true"

		const token = await service.mintParticipantToken({
			roomName: "room-1",
			identity: "user-1",
			displayName: "Test User",
			role: "client",
		})

		expect(token).toMatch(/^load-test\.[a-f0-9]{24}\.mock$/)
		expect(service.livekitWsUrl()).toBe("ws://127.0.0.1:17880")
	})

	it("requires credentials outside load-test mode", async () => {
		await expect(
			service.mintParticipantToken({
				roomName: "room-1",
				identity: "user-1",
				displayName: "Test User",
				role: "client",
			})
		).rejects.toThrow("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured")
	})
})

describe("LiveKitTokenService room presence (PAL-127)", () => {
	const listParticipants = jest.fn()
	let service: LiveKitTokenService

	beforeEach(() => {
		listParticipants.mockReset()
		mutableEnv.LOAD_TEST_MODE = "false"
		mutableEnv.LIVEKIT_URL = "https://lk.example.test"
		mutableEnv.LIVEKIT_API_KEY = "key"
		mutableEnv.LIVEKIT_API_SECRET = "secret"
		service = new LiveKitTokenService()
		jest
			.spyOn(RoomServiceClient.prototype, "listParticipants")
			.mockImplementation(listParticipants as never)
	})
	afterEach(() => jest.restoreAllMocks())

	it("can query presence only when LiveKit is configured and not in load-test mode", () => {
		expect(service.canQueryRoomPresence()).toBe(true)
		mutableEnv.LIVEKIT_API_SECRET = undefined
		expect(service.canQueryRoomPresence()).toBe(false)
		mutableEnv.LIVEKIT_API_SECRET = "secret"
		mutableEnv.LOAD_TEST_MODE = "true"
		expect(service.canQueryRoomPresence()).toBe(false)
	})

	it("counts connected participants", async () => {
		listParticipants.mockResolvedValue([{ identity: "a" }, { identity: "b" }])
		await expect(service.countRoomParticipants("room")).resolves.toBe(2)
	})

	it("reads a room LiveKit no longer knows as empty", async () => {
		listParticipants.mockRejectedValue(new Error("requested room does not exist"))
		await expect(service.countRoomParticipants("room")).resolves.toBe(0)
	})

	it("throws on any other failure so the caller can fail safe", async () => {
		listParticipants.mockRejectedValue(new Error("503 service unavailable"))
		await expect(service.countRoomParticipants("room")).rejects.toThrow("503")
	})

	it("throws when LiveKit is not configured", async () => {
		mutableEnv.LIVEKIT_URL = undefined
		await expect(service.countRoomParticipants("room")).rejects.toThrow("not configured")
	})
})
