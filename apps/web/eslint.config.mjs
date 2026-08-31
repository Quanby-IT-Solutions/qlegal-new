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
		files: ["features/profile/components/attestation-template-profile-card.test.tsx"],
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: [
						"features/profile/components/attestation-template-profile-card.test.tsx",
					],
					defaultProject: "./tsconfig.test.json",
				},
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
