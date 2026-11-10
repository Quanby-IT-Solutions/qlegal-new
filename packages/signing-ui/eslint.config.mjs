import { defineConfig } from "eslint/config"

import { packageConfig } from "@repo/eslint-config/pkg"

const HOST_BOUNDARY = {
	files: ["src/**/*.{ts,tsx}"],
	rules: {
		"no-restricted-imports": [
			"error",
			{
				patterns: [
					{
						group: ["better-auth", "better-auth/*", "@repo/auth", "@repo/auth/*"],
						message: "@repo/signing-ui cannot import Better Auth.",
					},
					{
						group: ["next", "next/*", "next-*"],
						message: "@repo/signing-ui cannot import Next.js.",
					},
					{
						group: ["react-router", "react-router/*"],
						message: "@repo/signing-ui cannot import react-router.",
					},
					{
						group: ["@orpc/*", "@tanstack/react-query", "@tanstack/react-query/*"],
						message: "@repo/signing-ui cannot import Qsign API hooks.",
					},
					{
						group: ["apps", "apps/*", "@", "@/*"],
						message: "@repo/signing-ui cannot import the web app.",
					},
				],
			},
		],
	},
}

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**"],
	},
	packageConfig,
	HOST_BOUNDARY
)
