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
			BETTER_AUTH_SECRET: "test-secret-with-enough-length-for-auth",
			BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3001",
		},
	},
})
