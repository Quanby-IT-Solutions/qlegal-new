import { defineConfig } from "eslint/config"

import { apiConfig } from "@repo/eslint-config/nest"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**", "src/metadata.ts", "scripts/**"],
	},
	apiConfig,
	{
		// Keep the normal lint pass lightweight. TypeScript type safety is checked
		// separately by `typecheck`; loading the full project service for every
		// backend file can exceed the Node heap in CI and on small deploy hosts.
		languageOptions: {
			parserOptions: {
				projectService: false,
			},
		},
		rules: {
			"@typescript-eslint/no-misused-promises": "off",
			"@typescript-eslint/no-floating-promises": "off",
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-explicit-any": "off",
		},
	}
)
