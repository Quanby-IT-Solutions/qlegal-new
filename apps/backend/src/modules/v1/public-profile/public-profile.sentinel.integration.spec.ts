import { inArray } from "drizzle-orm"

import { PUBLIC_PROFILE_NOT_FOUND_MESSAGE, PublicProfileSchema } from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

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
