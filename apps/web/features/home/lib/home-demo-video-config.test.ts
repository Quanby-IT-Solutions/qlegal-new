import { describe, expect, it, vi } from "vitest"

import { resolveMuxPlaybackId } from "./home-demo-video-config"

vi.mock("@/env", () => ({
	env: {
		NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID: "test-qlegal-playback-id",
		NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID: "test-notario-playback-id",
	},
}))

describe("QLegal video configuration", () => {
	it("uses QLegal's playback setting independently of NotarioPH", () => {
		expect(resolveMuxPlaybackId()).toBe("test-qlegal-playback-id")
	})
})
