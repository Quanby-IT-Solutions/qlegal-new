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

	it("no-ops deleteRoom in load-test mode", async () => {
		mutableEnv.LOAD_TEST_MODE = "true"
		await expect(service.deleteRoom("room-1")).resolves.toBeUndefined()
	})

	it("no-ops deleteRoom when LiveKit credentials are missing", async () => {
		await expect(service.deleteRoom("room-1")).resolves.toBeUndefined()
	})
})
