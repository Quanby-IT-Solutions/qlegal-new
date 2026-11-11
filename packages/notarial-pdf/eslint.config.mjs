import { defineConfig } from "eslint/config"

import { packageConfig } from "@repo/eslint-config/pkg"

const HOST_BOUNDARY = {
	files: ["src/**/*.ts"],
	rules: {
		"no-restricted-imports": [
			"error",
			{
				patterns: [
					{
						group: ["@repo/db", "@repo/db/*"],
						message: "@repo/notarial-pdf cannot import @repo/db.",
					},
					{
						group: ["@repo/auth", "@repo/auth/*"],
						message: "@repo/notarial-pdf cannot import @repo/auth.",
					},
					{
						group: ["drizzle-orm", "drizzle-orm/*"],
						message: "@repo/notarial-pdf cannot import drizzle-orm.",
					},
					{
						group: ["@nestjs/*"],
						message: "@repo/notarial-pdf cannot import NestJS.",
					},
					{
						group: ["@supabase/*"],
						message: "@repo/notarial-pdf cannot import Supabase.",
					},
					{
						group: ["apps", "apps/*"],
						message: "@repo/notarial-pdf cannot import application packages.",
					},
				],
			},
		],
	},
}

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**", "src/notarial-asset-bytes.ts"],
	},
	packageConfig,
	HOST_BOUNDARY
)
