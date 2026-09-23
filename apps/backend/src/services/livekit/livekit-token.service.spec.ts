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

const mockDeleteRoom = jest.fn()
const mockRoomServiceClientCtor = jest.fn()

jest.mock("livekit-server-sdk", () => {
	const actual = jest.requireActual("livekit-server-sdk")
	return {
		...actual,
		RoomServiceClient: class {
			constructor(...args: unknown[]) {
				mockRoomServiceClientCtor(...args)
			}
			deleteRoom(...args: unknown[]) {
				return mockDeleteRoom(...args)
			}
		},
	}
})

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

	describe("deleteRoom", () => {
		beforeEach(() => {
			mockDeleteRoom.mockReset()
			mockRoomServiceClientCtor.mockReset()
		})

		it("builds an https host from the configured wss URL and calls RoomServiceClient.deleteRoom", async () => {
			mutableEnv.LIVEKIT_URL = "wss://livekit.example.com"
			mutableEnv.LIVEKIT_API_KEY = "key-1"
			mutableEnv.LIVEKIT_API_SECRET = "secret-1"
			mockDeleteRoom.mockResolvedValue(undefined)

			await service.deleteRoom("qlegal-apt-apt-1")

			expect(mockRoomServiceClientCtor).toHaveBeenCalledWith(
				"https://livekit.example.com",
				"key-1",
				"secret-1"
			)
			expect(mockDeleteRoom).toHaveBeenCalledWith("qlegal-apt-apt-1")
		})

		it("returns without calling RoomServiceClient when LiveKit is not configured", async () => {
			// LIVEKIT_URL stays undefined (default from beforeEach)
			await service.deleteRoom("qlegal-apt-apt-1")

			expect(mockRoomServiceClientCtor).not.toHaveBeenCalled()
			expect(mockDeleteRoom).not.toHaveBeenCalled()
		})

		it("throws when LIVEKIT_URL is set but credentials are missing", async () => {
			mutableEnv.LIVEKIT_URL = "wss://livekit.example.com"

			await expect(service.deleteRoom("room-1")).rejects.toThrow(
				"LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured"
			)

			expect(mockRoomServiceClientCtor).not.toHaveBeenCalled()
		})
	})
})
