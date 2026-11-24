import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// Pin the timezone before workers start so date assertions do not depend on the machine's clock.
process.env.TZ = "Asia/Manila"

export default defineConfig({
	plugins: [react()],
	test: {
		environment: "jsdom",
		globalSetup: ["./vitest.global-setup.ts"],
		setupFiles: ["./vitest.setup.ts"],
		globals: true,
		// Avoid intermittent Windows child-process launch failures (spawn UNKNOWN).
		// Threads retain per-file isolation without launching a Node process per file.
		pool: process.platform === "win32" ? "threads" : "forks",
		maxWorkers: 2,
		// Component tests routinely exceed 5s under full-suite load (pre-push).
		// The legal-templates hub render passed in isolation and still crossed 15s once
		// while the rest of the suite was running.
		testTimeout: 30_000,
		passWithNoTests: true,
		coverage: {
			provider: "v8",
			reporter: ["text", "json", "json-summary", "html"],
			// Keep gates at/under current suite coverage; raise as more unit tests land.
			thresholds: {
				lines: 26,
				functions: 22,
				branches: 33,
				statements: 26,
			},
			exclude: [
				"**/*.config.*",
				"**/*.setup.*",
				"**/*.spec.*",
				"**/*.test.*",
				"**/*.d.ts",
				"**/node_modules/**",
			],
		},
	},
	resolve: {
		alias: {
			"@repo/contracts": path.resolve(__dirname, "../../packages/contracts/src/index.ts"),
			"@": path.resolve(__dirname, "."),
		},
	},
})
