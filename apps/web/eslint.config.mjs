import { defineConfig } from "eslint/config"

import { appConfig, restrictEnvAccess } from "@repo/eslint-config/next"

/** @type {import("eslint").Linter.Config[]} */
export default defineConfig(
	{
		ignores: [".next/**", "public/**"],
	},
	appConfig,
	restrictEnvAccess,
	{
		files: ["features/legal-templates/**/*.tsx"],
		rules: {
			"react/no-unescaped-entities": "off",
		},
	}
)
