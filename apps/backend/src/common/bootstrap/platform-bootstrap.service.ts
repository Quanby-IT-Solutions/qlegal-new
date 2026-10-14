import { Injectable, Logger, OnModuleInit } from "@nestjs/common"

import { platforms } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { PLATFORM_BRAND_NAMES } from "@/common/platform/platform-brand"

const PLATFORM_SEEDS: Array<typeof platforms.$inferInsert> = [
	{
		id: "qlegal",
		slug: "qlegal",
		name: "QLegal",
		brandName: PLATFORM_BRAND_NAMES.qlegal!,
		publicOrigin: null,
		status: "active",
	},
	{
		id: "notarioph",
		slug: "notarioph",
		name: "Notario.ph",
		brandName: PLATFORM_BRAND_NAMES.notarioph!,
		publicOrigin: null,
		status: "active",
	},
]

@Injectable()
export class PlatformBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(PlatformBootstrapService.name)

	async onModuleInit(): Promise<void> {
		const now = new Date()

		for (const seed of PLATFORM_SEEDS) {
			await db
				.insert(platforms)
				.values({
					...seed,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: platforms.id,
					set: {
						slug: seed.slug,
						name: seed.name,
						brandName: seed.brandName,
						publicOrigin: seed.publicOrigin,
						status: seed.status,
						deletedAt: null,
						updatedAt: now,
					},
				})
		}

		this.logger.log("Platform seeds synced")
	}
}
