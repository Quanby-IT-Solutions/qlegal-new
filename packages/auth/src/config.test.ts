import { describe, expect, it } from "vitest"

import { resolveOAuthCookieCleanupTargets } from "./config.js"

describe("resolveOAuthCookieCleanupTargets", () => {
	it("expires OAuth state cookies across auth paths and configured parent domains", () => {
		const targets = resolveOAuthCookieCleanupTargets({
			authCookieNames: ["better-auth.state", "better-auth.oauth_state"],
			origins: [
				"https://stg-qlegal.quanbyai.com",
				"https://causal-clapping-urgent.ngrok-free.dev",
				"http://localhost:3001",
			],
		})

		expect(targets).toContainEqual({
			name: "better-auth.state",
			domain: undefined,
			path: "/api/v1/auth",
		})
		expect(targets).toContainEqual({
			name: "better-auth.state",
			domain: ".quanbyai.com",
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "better-auth.oauth_state",
			domain: ".ngrok-free.dev",
			path: "/api/v1/auth",
		})
		expect(targets).not.toContainEqual({
			name: "better-auth.state",
			domain: ".localhost",
			path: "/",
		})
	})
})
