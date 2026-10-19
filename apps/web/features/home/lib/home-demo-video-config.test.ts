import { describe, expect, it, vi } from "vitest"

import { resolveMuxPlaybackId } from "./home-demo-video-config"

vi.mock("@/env", () => ({
	env: {
		NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID: "test-qlegal-playback-id",
		NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID: "test-notario-playback-id",
	},
}))

describe("NotarioPH video configuration", () => {
	it("uses NotarioPH's playback setting independently of QLegal", () => {
		expect(resolveMuxPlaybackId()).toBe("test-notario-playback-id")
	})
})
