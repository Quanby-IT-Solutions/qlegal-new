import path from "node:path"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
	plugins: [react()],
	test: {
		environment: "jsdom",
		setupFiles: ["./vitest.setup.ts"],
		globals: true,
		passWithNoTests: true,
		testTimeout: 15_000,
		hookTimeout: 15_000,
		exclude: ["**/node_modules/**", "**/dist/**"],
	},
	resolve: {
		alias: {
			"@repo/qsign-contracts/signature-orientation": path.join(
				rootDir,
				"../qsign-contracts/src/modules/v1/signing/signature-orientation.ts"
			),
			"@repo/qsign-contracts/field-geometry": path.join(
				rootDir,
				"../qsign-contracts/src/modules/v1/field-layouts/field-geometry.ts"
			),
			"@repo/signing-ui/pdf": path.join(rootDir, "src/pdf-document.tsx"),
			"@": rootDir,
		},
	},
})
