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
		files: ["**/*.test.ts", "**/*.test.tsx"],
		languageOptions: {
			parserOptions: {
				project: "./tsconfig.test.json",
				projectService: false,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		files: ["features/legal-templates/**/*.tsx"],
		rules: {
			"react/no-unescaped-entities": "off",
		},
	}
)
