import { and, eq, inArray } from "drizzle-orm"

import {
	PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
	PublicProfileSchema,
	resolveAccountRoleBadge,
} from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import {
	buildDirectoryKindSelect,
	buildDirectorySearchWhereClause,
	buildNotarizationReadyEnpFilter,
} from "@/modules/v1/appointments/lib/directory-search-filters"

import { PublicProfileService } from "./public-profile.service"

/**
 * The database client loads the real env module, which requires four variables at import.
 * Turbo forwards DATABASE_URL only. Fill the other three with fake defaults when they are
 * absent, then load the real module so this suite still uses the forwarded database URL.
 */
jest.mock("@/config/env.config", () => {
	// Turbo forwards DATABASE_URL only. Without it the real env module cannot load,
	// and failing the whole backend run blocks every push. The suite skips below.
	if (!process.env.DATABASE_URL) {
		return {
			env: {
				DATABASE_URL: "postgres://127.0.0.1:5432/qlegal_skipped_test",
				DATABASE_POOL_MAX: 1,
			},
		}
	}
	process.env.CORS_ORIGINS ??= "http://test.invalid"
	process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://test.invalid"
	process.env.BETTER_AUTH_SECRET ??= "test-only-not-a-secret"
	return jest.requireActual("@/config/env.config")
})

const suite = process.env.DATABASE_URL ? describe : describe.skip

/**
 * Seeds real rows, including a unique email and fee, and reads them back through the anonymous
 * service. The unit spec feeds a fake row object; this one proves the SQL select never returns
 * those columns.
 */

const SENTINEL_EMAIL = "t005.sentinel.864201@example.invalid"
const SENTINEL_FEE = 864201
const SENTINEL_PHONE = "+63917864201"
const SENTINEL_ADDRESS = "SENTINEL-OFFICE-864201 Hidden Street"
const SENTINEL_HOME = "SENTINEL-HOME-864201"
const SENTINEL_TIN = "864-201-864"
const SENTINEL_NPN = "NPN-SENTINEL-864201"

const IDS = {
	soloUser: "t005_solo_enp",
	lawyerUser: "t005_lawyer",
	firmUser: "t005_firm_enp",
	legacyUser: "t005_legacy_firm_enp",
	owner: "t005_org_owner",
	soloOrg: "t005_solo_org",
	lawyerOrg: "t005_lawyer_org",
	firmOrg: "t005_firm_org",
	firmPersonalOrg: "t005_firm_personal_org",
	legacyOrg: "t005_legacy_firm_org",
}

const USER_IDS = [IDS.soloUser, IDS.lawyerUser, IDS.firmUser, IDS.legacyUser, IDS.owner]
const ORG_IDS = [IDS.soloOrg, IDS.lawyerOrg, IDS.firmOrg, IDS.firmPersonalOrg, IDS.legacyOrg]

function service() {
	return new PublicProfileService({
		liveWorkspaceByUser: async () => new Map<string, string>(),
	} as never)
}

async function errorOf(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		return error as { code?: string; message?: string }
	}
	throw new Error("expected a rejection")
}

async function wipe() {
	await db.delete(enpProfiles).where(inArray(enpProfiles.userId, USER_IDS))
	await db.delete(subOrgs).where(inArray(subOrgs.id, ORG_IDS))
	await db.delete(users).where(inArray(users.id, USER_IDS))
}

beforeAll(async () => {
	const databaseUrl = new URL(env.DATABASE_URL)
	const databaseName = databaseUrl.pathname.replace(/^\//, "")
	const local =
		databaseUrl.hostname === "127.0.0.1" ||
		databaseUrl.hostname === "localhost" ||
		databaseUrl.hostname === "::1"
	if (!local || !databaseName.endsWith("_test")) {
		throw new Error(
			`Sentinel suite requires a local throwaway database, got ${databaseUrl.hostname}/${databaseName}`
		)
	}
	await wipe()
	await db.insert(users).values(
		USER_IDS.map(id => ({
			id,
			name: `User ${id}`,
			email: id === IDS.soloUser ? SENTINEL_EMAIL : `${id}@example.invalid`,
			emailVerified: true,
			emailMfaEnabled: false,
		}))
	)
	await db.insert(subOrgs).values([
		{ id: IDS.soloOrg, ownerId: IDS.owner, name: "Solo practice", kind: "personal" },
		{ id: IDS.lawyerOrg, ownerId: IDS.owner, name: "Lawyer practice", kind: "personal" },
		{ id: IDS.firmOrg, ownerId: IDS.owner, name: "Firm", kind: "firm" },
		{ id: IDS.firmPersonalOrg, ownerId: IDS.owner, name: "Firm ENP personal", kind: "personal" },
		{ id: IDS.legacyOrg, ownerId: IDS.owner, name: "Legacy firm org", kind: "firm" },
	])
	const future = new Date("2028-06-01T00:00:00.000Z")
	await db.insert(enpProfiles).values([
		{
			userId: IDS.soloUser,
			subOrgId: IDS.soloOrg,
			firstName: "Solo",
			lastName: "Notary",
			phoneE164: SENTINEL_PHONE,
			notaryAddress: SENTINEL_ADDRESS,
			homeStreet: SENTINEL_HOME,
			tin: SENTINEL_TIN,
			npnCommissionNo: SENTINEL_NPN,
			rollNo: "ROLL-864201",
			commissionValidUntil: future,
			commissionCertificateStatus: "approved",
			scCommissionStatus: "active",
			certificateStatus: "certified",
			courseCompletedAt: new Date("2024-01-01T00:00:00.000Z"),
			directoryBaseFeePhp: SENTINEL_FEE,
			cityProvince: "Makati",
			bionote: "Public bio only.",
			servicesProvided: [],
		},
		{
			userId: IDS.lawyerUser,
			subOrgId: IDS.lawyerOrg,
			firstName: "Lara",
			lastName: "Counsel",
			phoneE164: "+639170000001",
			directoryBaseFeePhp: 111,
			commissionCertificateStatus: "none",
			certificateStatus: "certified",
			courseCompletedAt: new Date("2024-01-01T00:00:00.000Z"),
			servicesProvided: ["notarization", "consultation"],
			cityProvince: "Cebu",
			npnCommissionNo: "SHOULD-NOT-MAKE-THEM-AN-ENP",
		},
		{
			userId: IDS.firmUser,
			subOrgId: IDS.firmPersonalOrg,
			firmSubOrgId: IDS.firmOrg,
			firstName: "Firm",
			lastName: "Member",
			commissionCertificateStatus: "approved",
			rollNo: "ROLL-FIRM",
			npnCommissionNo: "NPN-FIRM",
			commissionValidUntil: future,
			scCommissionStatus: "active",
			certificateStatus: "certified",
			courseCompletedAt: new Date("2024-01-01T00:00:00.000Z"),
			directoryBaseFeePhp: 222,
			servicesProvided: [],
		},
		{
			userId: IDS.legacyUser,
			subOrgId: IDS.legacyOrg,
			firstName: "Legacy",
			lastName: "Firm",
			commissionCertificateStatus: "approved",
			rollNo: "ROLL-LEGACY",
			npnCommissionNo: "NPN-LEGACY",
			commissionValidUntil: future,
			scCommissionStatus: "active",
			certificateStatus: "certified",
			courseCompletedAt: new Date("2024-01-01T00:00:00.000Z"),
			directoryBaseFeePhp: 333,
			servicesProvided: [],
		},
	] as never)
})

afterAll(wipe)

suite("publicProfile.get seeded allow-list", () => {
	it("does not return the seeded email, fee, phone, address, TIN or commission number", async () => {
		const profile = await service().get(IDS.soloUser)
		const json = JSON.stringify(profile)

		expect(PublicProfileSchema.parse(profile)).toEqual(profile)
		expect(profile.displayName).toBe("Atty. Solo Notary")
		expect(profile.kind).toBe("enp")
		expect(profile.offers).toEqual({ notarization: true, consultation: true })
		for (const secret of [
			SENTINEL_EMAIL,
			String(SENTINEL_FEE),
			SENTINEL_PHONE,
			SENTINEL_ADDRESS,
			SENTINEL_HOME,
			SENTINEL_TIN,
			SENTINEL_NPN,
			"864201",
		]) {
			expect(json).not.toContain(secret)
		}
		expect(json.toLowerCase()).not.toContain("email")
		// Strict output rejects an extra key; it does not strip one into the response.
		expect(PublicProfileSchema.safeParse({ ...profile, email: SENTINEL_EMAIL }).success).toBe(false)
	})

	it("agrees with the account badge for the solo ENP, the firm-member ENP, and the lawyer", async () => {
		const now = new Date()
		for (const userId of [IDS.soloUser, IDS.firmUser, IDS.lawyerUser]) {
			const profile = await service().get(userId)
			const [row] = await db
				.select({
					rollNo: enpProfiles.rollNo,
					npnCommissionNo: enpProfiles.npnCommissionNo,
					courseCompletedAt: enpProfiles.courseCompletedAt,
					commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
					scCommissionStatus: enpProfiles.scCommissionStatus,
					commissionValidUntil: enpProfiles.commissionValidUntil,
				})
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
			const badge = resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: row?.rollNo,
				npnCommissionNo: row?.npnCommissionNo,
				courseCompletedAt: row?.courseCompletedAt,
				commissionCertificateStatus: row?.commissionCertificateStatus,
				scCommissionStatus: row?.scCommissionStatus,
				commissionValidUntil: row?.commissionValidUntil,
				now,
			})
			expect(profile.kind).toBe(badge === "enp" ? "enp" : "lawyer")
		}
		expect((await service().get(IDS.soloUser)).kind).toBe("enp")
		expect((await service().get(IDS.firmUser)).kind).toBe("enp")
	})

	it("trims a padded SC status the same way as the badge", async () => {
		const now = new Date()
		try {
			for (const padded of [" Suspended ", "REVOKED ", " canceled "]) {
				await db
					.update(enpProfiles)
					.set({ scCommissionStatus: padded })
					.where(eq(enpProfiles.userId, IDS.soloUser))
				const profile = await service().get(IDS.soloUser)
				const [row] = await db
					.select({
						rollNo: enpProfiles.rollNo,
						npnCommissionNo: enpProfiles.npnCommissionNo,
						courseCompletedAt: enpProfiles.courseCompletedAt,
						commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
						scCommissionStatus: enpProfiles.scCommissionStatus,
						commissionValidUntil: enpProfiles.commissionValidUntil,
					})
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, IDS.soloUser))
				const badge = resolveAccountRoleBadge({
					hasEnpProfile: true,
					rollNumber: row?.rollNo,
					npnCommissionNo: row?.npnCommissionNo,
					courseCompletedAt: row?.courseCompletedAt,
					commissionCertificateStatus: row?.commissionCertificateStatus,
					scCommissionStatus: row?.scCommissionStatus,
					commissionValidUntil: row?.commissionValidUntil,
					now,
				})
				expect(profile.kind).toBe(badge === "enp" ? "enp" : "lawyer")
				expect(badge).toBe("lawyer")
			}
		} finally {
			await db
				.update(enpProfiles)
				.set({ scCommissionStatus: "active" })
				.where(eq(enpProfiles.userId, IDS.soloUser))
		}
	})

	it("serves an ENP only when the course is complete, and not-found for a client badge", async () => {
		const now = new Date("2026-11-23T15:04:00.000Z")
		const future = new Date("2028-06-01T00:00:00.000Z")
		const course = new Date("2024-01-01T00:00:00.000Z")
		const cases: Array<{
			courseCompletedAt: Date | null
			lawyerVerificationStatus: "none" | "approved"
			commissionCertificateStatus: "none" | "approved"
			rollNo: string | null
			npnCommissionNo: string | null
			scCommissionStatus: string | null
			commissionValidUntil: Date | null
		}> = [
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "active",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: null,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "active",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: " Suspended ",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "REVOKED ",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "\tSUSPENDED",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "suspended\n",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "\t",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "active",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: "\n",
				scCommissionStatus: "active",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "ROLL-864201",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "\u00a0SUSPENDED",
				commissionValidUntil: future,
			},
			{
				courseCompletedAt: course,
				lawyerVerificationStatus: "none",
				commissionCertificateStatus: "approved",
				rollNo: "\ufeff",
				npnCommissionNo: SENTINEL_NPN,
				scCommissionStatus: "active",
				commissionValidUntil: future,
			},
		]
		const mismatches: Array<Record<string, unknown>> = []
		try {
			for (const row of cases) {
				await db.update(enpProfiles).set(row).where(eq(enpProfiles.userId, IDS.soloUser))
				const badge = resolveAccountRoleBadge({
					hasEnpProfile: true,
					courseCompletedAt: row.courseCompletedAt,
					lawyerVerificationStatus: row.lawyerVerificationStatus,
					commissionCertificateStatus: row.commissionCertificateStatus,
					rollNumber: row.rollNo,
					npnCommissionNo: row.npnCommissionNo,
					scCommissionStatus: row.scCommissionStatus,
					commissionValidUntil: row.commissionValidUntil,
					now,
				})
				const [selected] = await db
					.select({
						kind: buildDirectoryKindSelect(now),
						ready: buildNotarizationReadyEnpFilter(now),
					})
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, IDS.soloUser))
				const listed = await db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.innerJoin(users, eq(users.id, enpProfiles.userId))
					.where(and(eq(enpProfiles.userId, IDS.soloUser), buildDirectorySearchWhereClause({})))
				const expectedKind = badge === "client" ? null : badge
				if (selected?.ready !== (badge === "enp") || selected?.kind !== expectedKind) {
					mismatches.push({
						badge,
						kind: selected?.kind,
						ready: selected?.ready,
						scCommissionStatus: row.scCommissionStatus,
						rollNo: row.rollNo,
						npnCommissionNo: row.npnCommissionNo,
					})
					continue
				}
				if (badge === "client") {
					expect(selected?.kind).toBeNull()
					expect(listed).toHaveLength(0)
					const consultation = await db
						.select({ userId: enpProfiles.userId })
						.from(enpProfiles)
						.innerJoin(users, eq(users.id, enpProfiles.userId))
						.where(
							and(
								eq(enpProfiles.userId, IDS.soloUser),
								buildDirectorySearchWhereClause({ purpose: "consultation" })
							)
						)
					expect(consultation).toHaveLength(0)
					const missing = await errorOf(service().get(IDS.soloUser))
					expect(missing).toMatchObject({
						code: "NOT_FOUND",
						message: PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
					})
				} else {
					expect(selected?.kind).toBe(badge)
					const profile = await service().get(IDS.soloUser)
					expect(profile.kind).toBe(badge)
				}
			}
		} finally {
			await db
				.update(enpProfiles)
				.set({
					courseCompletedAt: course,
					lawyerVerificationStatus: "none",
					commissionCertificateStatus: "approved",
					rollNo: "ROLL-864201",
					npnCommissionNo: SENTINEL_NPN,
					scCommissionStatus: "active",
					commissionValidUntil: future,
				})
				.where(eq(enpProfiles.userId, IDS.soloUser))
		}
		expect(mismatches).toEqual([])
	})

	it("gives a lawyer consultation only, even when servicesProvided lists notarization", async () => {
		const profile = await service().get(IDS.lawyerUser)
		expect(profile.kind).toBe("lawyer")
		expect(profile.offers).toEqual({ notarization: false, consultation: true })
		expect(profile.commission).toBeNull()
		expect(JSON.stringify(profile)).not.toContain("SHOULD-NOT-MAKE-THEM-AN-ENP")
	})

	it("returns the same not-found for a legacy firm-org ENP and for an unknown id", async () => {
		const unknown = await errorOf(service().get("t005_unknown"))
		const legacy = await errorOf(service().get(IDS.legacyUser))
		expect(legacy.code).toBe("NOT_FOUND")
		expect(legacy.message).toBe(PUBLIC_PROFILE_NOT_FOUND_MESSAGE)
		expect(legacy.message).toBe(unknown.message)
		expect(legacy.code).toBe(unknown.code)
	})

	it("serves a page for an ENP who is a firm member on a personal org (firmSubOrgId set), same as the directory", async () => {
		const profile = await service().get(IDS.firmUser)
		const json = JSON.stringify(profile)

		// Exactly the allow-listed keys, strictly parsed, nothing extra.
		expect(Object.keys(profile).toSorted()).toEqual(
			[
				"bionote",
				"city",
				"commission",
				"displayName",
				"id",
				"isOnline",
				"kind",
				"offers",
				"photoUrl",
			].toSorted()
		)
		expect(PublicProfileSchema.parse(profile)).toEqual(profile)
		expect(profile).toMatchObject({
			id: IDS.firmUser,
			displayName: "Atty. Firm Member",
			kind: "enp",
			offers: { notarization: true, consultation: true },
		})
		// The firm's id, the member's own org id and their private fields stay out.
		for (const secret of [IDS.firmOrg, IDS.firmPersonalOrg, "ROLL-FIRM", "NPN-FIRM", "222"]) {
			expect(json).not.toContain(secret)
		}
	})

	it("returns the identical not-found for an ENP whose own sub-org is a firm", async () => {
		const unknown = await errorOf(service().get("t005_unknown"))
		const inFirmOrg = await errorOf(service().get(IDS.legacyUser))
		expect(inFirmOrg).toMatchObject({
			code: "NOT_FOUND",
			message: PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
		})
		expect(inFirmOrg.code).toBe(unknown.code)
		expect(inFirmOrg.message).toBe(unknown.message)
	})
})

suite("publicProfile.online seeded not-found parity", () => {
	it("returns only isOnline for an eligible page", async () => {
		await expect(service().online(IDS.soloUser)).resolves.toEqual({ isOnline: false })
		await expect(service().online(IDS.firmUser)).resolves.toEqual({ isOnline: false })
	})

	it("returns the same not-found as get for an unknown id and for an ENP whose own sub-org is a firm", async () => {
		const getUnknown = await errorOf(service().get("t005_unknown"))
		const unknown = await errorOf(service().online("t005_unknown"))
		const inFirmOrg = await errorOf(service().online(IDS.legacyUser))
		for (const error of [unknown, inFirmOrg]) {
			expect(error).toMatchObject({ code: "NOT_FOUND", message: PUBLIC_PROFILE_NOT_FOUND_MESSAGE })
			expect(error.code).toBe(getUnknown.code)
			expect(error.message).toBe(getUnknown.message)
		}
	})
})
