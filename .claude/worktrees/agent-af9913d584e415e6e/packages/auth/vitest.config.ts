import { defineConfig } from "vitest/config"

export default defineConfig({
	test: {
		environment: "node",
		globals: true,
		passWithNoTests: true,
		include: ["src/**/*.test.ts"],
		exclude: ["dist/**", "node_modules/**"],
		env: {
			TZ: "UTC",
			// Disposable, random, test-only — not a real secret. Must not match CFG-1's placeholder markers.
			BETTER_AUTH_SECRET: "376d295d65af5713842c42c903955c1aa6447d7139bef7c9d32d81e57a9856b6",
			BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3001",
		},
	},
})
