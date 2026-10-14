import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
	OnModuleInit,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import { and, asc, count, eq, or } from "drizzle-orm"

import { enpPartnerApplications, enpProfiles, onboardingPartners } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"
import { env, publicAppUrl } from "@/config/env.config"

const DEFAULT_PLATFORM_ID = "qlegal"

const DEFAULT_ONBOARDING_PARTNERS = [
	{
		id: "op_quanbylegal",
		slug: "quanbylegal",
		displayName: "Quanby Legal",
		joinToken: "enp-partner-quanbylegal",
		sortOrder: 0,
	},
	{
		id: "op_notarioph",
		slug: "notario.ph",
		displayName: "NotarioPH",
		joinToken: "enp-partner-notarioph",
		sortOrder: 1,
	},
	{
		id: "op_juanpay",
		slug: "juanpay",
		displayName: "JuanPay",
		joinToken: "enp-partner-juanpay",
		sortOrder: 2,
	},
	{
		id: "op_sbma",
		slug: "sbma",
		displayName: "SBMA",
		joinToken: "enp-partner-sbma",
		sortOrder: 3,
	},
] as const

type CreateInput = V1Inputs["onboardingPartners"]["adminCreate"]
type UpdateInput = V1Inputs["onboardingPartners"]["adminUpdate"]

@Injectable()
export class OnboardingPartnersService implements OnModuleInit {
	private readonly logger = new Logger(OnboardingPartnersService.name)

	async onModuleInit() {
		if (env.NODE_ENV !== "development") return
		await this.ensureDefaultPartners()
	}

	private async ensureDefaultPartners() {
		const [existing] = await db
			.select({ n: count() })
			.from(onboardingPartners)
			.where(eq(onboardingPartners.platformId, DEFAULT_PLATFORM_ID))
		const n = existing?.n ?? 0
		if (Number(n) > 0) return

		const now = new Date()
		await db
			.insert(onboardingPartners)
			.values(
				DEFAULT_ONBOARDING_PARTNERS.map(partner => ({
					id: partner.id,
					platformId: DEFAULT_PLATFORM_ID,
					slug: partner.slug,
					displayName: partner.displayName,
					joinToken: partner.joinToken,
					isActive: true,
					sortOrder: partner.sortOrder,
					createdAt: now,
					updatedAt: now,
				}))
			)
			.onConflictDoNothing({
				target: [onboardingPartners.platformId, onboardingPartners.slug],
			})

		this.logger.log("Seeded default onboarding partners for local development")
	}

	async listActive() {
		const rows = await db
			.select({
				id: onboardingPartners.id,
				slug: onboardingPartners.slug,
				displayName: onboardingPartners.displayName,
			})
			.from(onboardingPartners)
			.where(eq(onboardingPartners.isActive, true))
			.orderBy(asc(onboardingPartners.sortOrder), asc(onboardingPartners.displayName))

		return { items: rows }
	}

	async resolve(tokenOrSlug: string) {
		const trimmed = tokenOrSlug.trim()
		if (!trimmed) throw new NotFoundException("Partner not found")

		const [row] = await db
			.select()
			.from(onboardingPartners)
			.where(
				and(
					eq(onboardingPartners.isActive, true),
					or(eq(onboardingPartners.slug, trimmed), eq(onboardingPartners.joinToken, trimmed))
				)
			)
			.limit(1)

		if (!row) throw new NotFoundException("Partner not found")

		return {
			id: row.id,
			slug: row.slug,
			displayName: row.displayName,
			joinUrl: this.joinUrl(row.joinToken),
			locked: true as const,
		}
	}

	async findActiveBySlugOrId(slugOrId: string | undefined | null) {
		const trimmed = slugOrId?.trim()
		if (!trimmed) return null

		const [row] = await db
			.select()
			.from(onboardingPartners)
			.where(
				and(
					eq(onboardingPartners.isActive, true),
					or(eq(onboardingPartners.id, trimmed), eq(onboardingPartners.slug, trimmed))
				)
			)
			.limit(1)

		return row ?? null
	}

	async adminList() {
		const rows = await db
			.select()
			.from(onboardingPartners)
			.orderBy(asc(onboardingPartners.sortOrder), asc(onboardingPartners.displayName))

		return rows.map(row => this.toAdmin(row))
	}

	async adminVolume() {
		const partners = await db
			.select({
				id: onboardingPartners.id,
				slug: onboardingPartners.slug,
				displayName: onboardingPartners.displayName,
				isActive: onboardingPartners.isActive,
			})
			.from(onboardingPartners)
			.orderBy(asc(onboardingPartners.sortOrder), asc(onboardingPartners.displayName))

		const enpCounts = await db
			.select({
				partnerId: enpProfiles.onboardingPartnerId,
				n: count(),
			})
			.from(enpProfiles)
			.groupBy(enpProfiles.onboardingPartnerId)

		const appCounts = await db
			.select({
				partnerId: enpPartnerApplications.onboardingPartnerId,
				n: count(),
			})
			.from(enpPartnerApplications)
			.groupBy(enpPartnerApplications.onboardingPartnerId)

		const enpByPartner = new Map(
			enpCounts.filter(r => r.partnerId).map(r => [r.partnerId as string, Number(r.n)])
		)
		const appByPartner = new Map(
			appCounts.filter(r => r.partnerId).map(r => [r.partnerId as string, Number(r.n)])
		)

		return {
			items: partners.map(p => ({
				id: p.id,
				slug: p.slug,
				displayName: p.displayName,
				isActive: p.isActive,
				enpSignupCount: enpByPartner.get(p.id) ?? 0,
				partnerApplicationCount: appByPartner.get(p.id) ?? 0,
			})),
		}
	}

	async adminCreate(input: CreateInput) {
		const slug = input.slug.trim().toLowerCase()
		const [existing] = await db
			.select({ id: onboardingPartners.id })
			.from(onboardingPartners)
			.where(eq(onboardingPartners.slug, slug))
			.limit(1)
		if (existing) {
			throw new BadRequestException(`Partner slug "${slug}" already exists`)
		}

		const now = new Date()
		const [row] = await db
			.insert(onboardingPartners)
			.values({
				slug,
				displayName: input.displayName.trim(),
				joinToken: this.newJoinToken(slug),
				isActive: input.isActive ?? true,
				sortOrder: input.sortOrder ?? 100,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!row) throw new BadRequestException("Failed to create partner")
		return this.toAdmin(row)
	}

	async adminUpdate(input: UpdateInput) {
		const [existing] = await db
			.select()
			.from(onboardingPartners)
			.where(eq(onboardingPartners.id, input.id))
			.limit(1)
		if (!existing) throw new NotFoundException("Partner not found")

		const [row] = await db
			.update(onboardingPartners)
			.set({
				...(input.displayName !== undefined ? { displayName: input.displayName.trim() } : {}),
				...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
				...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
				updatedAt: new Date(),
			})
			.where(eq(onboardingPartners.id, input.id))
			.returning()

		if (!row) throw new NotFoundException("Partner not found")
		return this.toAdmin(row)
	}

	async adminRotateToken(id: string) {
		const [existing] = await db
			.select()
			.from(onboardingPartners)
			.where(eq(onboardingPartners.id, id))
			.limit(1)
		if (!existing) throw new NotFoundException("Partner not found")

		const [row] = await db
			.update(onboardingPartners)
			.set({
				joinToken: this.newJoinToken(existing.slug),
				updatedAt: new Date(),
			})
			.where(eq(onboardingPartners.id, id))
			.returning()

		if (!row) throw new NotFoundException("Partner not found")
		return this.toAdmin(row)
	}

	private newJoinToken(slug: string): string {
		const safe = slug
			.replace(/[^a-z0-9]+/gi, "-")
			.replace(/^-|-$/g, "")
			.toLowerCase()
		return `enp-partner-${safe}-${randomBytes(8).toString("base64url")}`
	}

	private joinUrl(joinToken: string): string {
		return `${publicAppUrl().replace(/\/$/, "")}/join/enp-partner/${joinToken}`
	}

	private toAdmin(row: typeof onboardingPartners.$inferSelect) {
		return {
			id: row.id,
			slug: row.slug,
			displayName: row.displayName,
			joinToken: row.joinToken,
			joinUrl: this.joinUrl(row.joinToken),
			isActive: row.isActive,
			sortOrder: row.sortOrder,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}
}
