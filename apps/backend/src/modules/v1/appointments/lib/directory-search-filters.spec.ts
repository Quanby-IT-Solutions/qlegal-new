import type { SQL } from "drizzle-orm"
import { PgDialect } from "drizzle-orm/pg-core"

import type { DirectorySearchInput } from "@repo/contracts"

import {
	buildApprovedEnpFilter,
	buildCompleteNotarialCredentialsFilter,
	buildDirectoryFirmScopeClause,
	buildDirectoryKindSelect,
	buildDirectorySearchSessionModeFilter,
	buildDirectorySearchSpecializationFilter,
	buildDirectorySearchWhereClause,
	buildNotarizationReadyEnpFilter,
	JS_TRIM_EDGES,
	resolveDirectoryFirmAudience,
	startOfUtcDay,
} from "./directory-search-filters"

const dialect = new PgDialect()

function quoteLegacyLiteral(value: string): string {
	return `'${value.replace(/'/g, "''")}'`
}

function inlineParams(query: { sql: string; params: unknown[] }): string {
	let sqlText = query.sql
	for (let index = query.params.length - 1; index >= 0; index -= 1) {
		const param = query.params[index]
		const placeholder = `$${index + 1}`
		const literal = typeof param === "string" ? quoteLegacyLiteral(param) : String(param)
		sqlText = sqlText.replaceAll(placeholder, () => literal)
	}
	return sqlText
}

function normalizeDirectoryIdentifiers(sqlText: string): string {
	return sqlText
		.replaceAll('"enp_profiles"."certificate_status"', "enp_profiles.certificate_status")
		.replaceAll('"enp_profiles"."city_province"', "enp_profiles.city_province")
		.replaceAll('"enp_profiles"."directory_base_fee_php"', "enp_profiles.directory_base_fee_php")
		.replaceAll(
			'"enp_profiles"."directory_specializations"',
			"enp_profiles.directory_specializations"
		)
		.replaceAll('"enp_profiles"."directory_offered_modes"', "enp_profiles.directory_offered_modes")
		.replaceAll('"users"."deleted_at"', "users.deleted_at")
		.replace(/\s+/g, " ")
		.trim()
}

function render(clause: SQL): { sql: string; params: unknown[]; inlined: string } {
	const query = dialect.sqlToQuery(clause)
	return {
		sql: query.sql,
		params: query.params,
		inlined: normalizeDirectoryIdentifiers(inlineParams(query)),
	}
}

function legacySpecializationFilter(value: string): string {
	return `(cardinality(enp_profiles.directory_specializations) = 0 OR enp_profiles.directory_specializations @> ARRAY[${quoteLegacyLiteral(value)}]::text[])`
}

function legacySessionModeFilter(value: string): string {
	return `(enp_profiles.directory_offered_modes @> ARRAY[${quoteLegacyLiteral(value)}]::text[])`
}

describe("directory search filters", () => {
	it("matches the legacy specialization filter for quote-bearing input while parameterizing the value", () => {
		const value = "ack'nowledgment"

		const query = render(buildDirectorySearchSpecializationFilter(value))

		expect(query.params).toEqual([value])
		expect(query.sql).not.toContain(value)
		expect(query.inlined).toBe(legacySpecializationFilter(value))
	})

	it("matches the legacy session-mode filter for quote-bearing input while parameterizing the value", () => {
		const value = "hy'brid"

		const query = render(buildDirectorySearchSessionModeFilter(value))

		expect(query.params).toEqual([value])
		expect(query.sql).not.toContain(value)
		expect(query.inlined).toBe(legacySessionModeFilter(value))
	})

	it("builds the full directory search clause without inlining quote-bearing inputs", () => {
		const input: DirectorySearchInput = {
			city: "Quezon's",
			maxBaseFee: 750,
			notarizationType: "ack'nowledgment" as DirectorySearchInput["notarizationType"],
			sessionMode: "hy'brid" as DirectorySearchInput["sessionMode"],
		}

		const query = render(buildDirectorySearchWhereClause(input))

		expect(query.params).toEqual([
			"approved",
			JS_TRIM_EDGES,
			JS_TRIM_EDGES,
			JS_TRIM_EDGES,
			startOfUtcDay(new Date()),
			"%Quezon's%",
			750,
			input.notarizationType,
			input.sessionMode,
		])
		expect(query.sql).not.toContain("Quezon's")
		expect(query.sql).not.toContain(input.notarizationType)
		expect(query.sql).not.toContain(input.sessionMode)
		expect(query.inlined).toContain("enp_profiles.city_province ilike '%Quezon''s%'")
		expect(query.inlined).toContain("enp_profiles.directory_base_fee_php <= 750")
		expect(query.inlined).toContain(legacySpecializationFilter(input.notarizationType!))
		expect(query.inlined).toContain(legacySessionModeFilter(input.sessionMode!))
		expect(query.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)
		expect(query.inlined).not.toContain("certificate_id")
	})

	it("selects ENPs with the badge predicate, including course completion", () => {
		const lawyers = render(buildDirectorySearchWhereClause({ listing: "lawyers" }))
		expect(lawyers.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)
		expect(lawyers.inlined).toContain("course_completed_at")

		const notaries = render(buildDirectorySearchWhereClause({ listing: "notaries" }))
		expect(notaries.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)
		expect(notaries.inlined).toContain("course_completed_at")
		expect(notaries.inlined).toContain("regexp_replace(")
	})

	it("does not limit the consultation listing to enterprise-tier accounts", () => {
		const consultation = render(buildDirectorySearchWhereClause({ purpose: "consultation" }))
		expect(consultation.inlined).not.toContain("account_tier")

		const notarization = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(notarization.inlined).not.toContain("account_tier")

		const unspecified = render(buildDirectorySearchWhereClause({}))
		expect(unspecified.inlined).not.toContain("account_tier")
	})

	/**
	 * `services_provided` is a question nobody was asked until recently. An ENP who has not
	 * answered must keep appearing exactly where they do today — otherwise shipping this
	 * empties the directory — and an ENP who has answered is taken at their word.
	 */
	it("lists an ENP for a service unless they have said otherwise", () => {
		const consultation = render(buildDirectorySearchWhereClause({ purpose: "consultation" }))
		expect(consultation.inlined).toContain("jsonb_array_length")
		expect(consultation.inlined).toContain('["consultation"]')

		const notarization = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(notarization.inlined).toContain('["notarization"]')

		// No purpose asked, no service filter: the plain directory is unchanged.
		const unspecified = render(buildDirectorySearchWhereClause({}))
		expect(unspecified.inlined).not.toContain("services_provided")
	})

	it("allows course-completed lawyers into consultation search before commission approval", () => {
		const consultation = render(buildDirectorySearchWhereClause({ purpose: "consultation" }))
		expect(consultation.inlined).toContain("certificate_status")
		expect(consultation.inlined).toMatch(/course_completed_at.*is not null/)

		const lawyers = render(
			buildDirectorySearchWhereClause({ listing: "lawyers", purpose: "consultation" })
		)
		expect(lawyers.inlined).toMatch(/course_completed_at.*is not null/)
		expect(lawyers.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)

		const notarization = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(notarization.inlined).toContain("course_completed_at")
	})

	it("requires an approved commission certificate for the notarization listing", () => {
		const notarization = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(notarization.inlined).toContain(
			`"enp_profiles"."commission_certificate_status" = 'approved'`
		)
		expect(notarization.inlined).not.toContain("'certified'")
	})

	it("treats course-done profiles without an approved commission as lawyers", () => {
		const lawyers = render(buildDirectorySearchWhereClause({ listing: "lawyers" }))
		expect(lawyers.inlined).toContain(`"enp_profiles"."commission_certificate_status" = 'approved'`)
		expect(lawyers.inlined).toContain(`"enp_profiles"."sc_commission_status"`)
		expect(lawyers.inlined).not.toContain("ptr_no")
		expect(lawyers.inlined).not.toContain("now()")
		expect(lawyers.inlined).toMatch(/course_completed_at.*is not null/)
	})

	it("derives the directory kind from the lawyer badge filter", () => {
		const now = new Date("2026-11-23T15:04:00.000Z")
		const kind = render(buildDirectoryKindSelect(now))
		expect(kind.inlined).toContain("case when")
		expect(kind.inlined).toContain(`"enp_profiles"."commission_certificate_status" = 'approved'`)
		expect(kind.inlined).toContain("course_completed_at")
		expect(kind.inlined).toContain(`"enp_profiles"."sc_commission_status"`)
		expect(kind.inlined).not.toContain("ptr_no")
		expect(kind.inlined).not.toContain("now()")
		expect(kind.params).toContainEqual(startOfUtcDay(now))
	})

	it("agrees with the account badge on the rendered directory kind", async () => {
		const now = new Date("2026-11-23T15:04:00.000Z")
		const kindSql = render(buildDirectoryKindSelect(now))
		const readySql = render(buildNotarizationReadyEnpFilter(now))
		const kindRaw = dialect.sqlToQuery(buildDirectoryKindSelect(now)).sql
		const readyRaw = dialect.sqlToQuery(buildNotarizationReadyEnpFilter(now)).sql
		expect(kindSql.inlined).toContain("regexp_replace(")
		expect(readySql.inlined).toContain("regexp_replace(")
		expect(kindRaw).not.toContain("btrim(")
		expect(readyRaw).not.toContain("btrim(")
		expect(kindSql.params).toContain(JS_TRIM_EDGES)
		expect(readySql.params).toContain(JS_TRIM_EDGES)
		expect(JS_TRIM_EDGES.includes("\u00a0")).toBe(true)
		expect(JS_TRIM_EDGES.includes("\ufeff")).toBe(true)
		const databaseUrl = process.env.DATABASE_URL
		if (!databaseUrl) return
		const database = new URL(databaseUrl)
		const databaseName = database.pathname.replace(/^\//, "")
		const local =
			database.hostname === "127.0.0.1" ||
			database.hostname === "localhost" ||
			database.hostname === "::1"
		if (!local || !databaseName.endsWith("_test")) {
			throw new Error(
				`Directory kind SQL requires a local throwaway database, got ${database.hostname}/${databaseName}`
			)
		}
		process.env.CORS_ORIGINS ??= "http://test.invalid"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://test.invalid"
		process.env.BETTER_AUTH_SECRET ??= "test-only-not-a-secret"
		const { eq } = await import("drizzle-orm")
		const { enpProfiles, subOrgs, users } = await import("@repo/db/schema")
		const { resolveAccountRoleBadge } = await import("@repo/contracts")
		const { db } = await import("@/common/database/database.client")
		const userId = "t754_trim_agreement"
		const orgId = "t754_trim_org"
		const course = new Date("2024-01-01T00:00:00.000Z")
		const future = new Date("2028-06-01T00:00:00.000Z")
		const rows = [
			{ scCommissionStatus: "\tSUSPENDED", rollNo: "ROLL-1", npnCommissionNo: "NPN-1" },
			{ scCommissionStatus: "suspended\n", rollNo: "ROLL-1", npnCommissionNo: "NPN-1" },
			{ scCommissionStatus: "active", rollNo: "\t", npnCommissionNo: "NPN-1" },
			{ scCommissionStatus: "active", rollNo: "ROLL-1", npnCommissionNo: "\n" },
			{ scCommissionStatus: "\u00a0SUSPENDED", rollNo: "ROLL-1", npnCommissionNo: "NPN-1" },
			{ scCommissionStatus: "active", rollNo: "\ufeff", npnCommissionNo: "NPN-1" },
		]
		await db.delete(enpProfiles).where(eq(enpProfiles.userId, userId))
		await db.delete(subOrgs).where(eq(subOrgs.id, orgId))
		await db.delete(users).where(eq(users.id, userId))
		try {
			await db.insert(users).values({
				id: userId,
				name: "Trim agreement",
				email: "t754.trim.agreement@example.invalid",
				emailVerified: true,
				emailMfaEnabled: false,
			})
			await db.insert(subOrgs).values({
				id: orgId,
				ownerId: userId,
				name: "Trim agreement",
				kind: "personal",
			})
			await db.insert(enpProfiles).values({
				userId,
				subOrgId: orgId,
				firstName: "Trim",
				lastName: "Agreement",
				commissionCertificateStatus: "approved",
				certificateStatus: "certified",
				courseCompletedAt: course,
				commissionValidUntil: future,
				rollNo: "ROLL-1",
				npnCommissionNo: "NPN-1",
				scCommissionStatus: "active",
				servicesProvided: [],
			})
			for (const row of rows) {
				await db.update(enpProfiles).set(row).where(eq(enpProfiles.userId, userId))
				const badge = resolveAccountRoleBadge({
					hasEnpProfile: true,
					courseCompletedAt: course,
					lawyerVerificationStatus: "none",
					commissionCertificateStatus: "approved",
					rollNumber: row.rollNo,
					npnCommissionNo: row.npnCommissionNo,
					scCommissionStatus: row.scCommissionStatus,
					commissionValidUntil: future,
					now,
				})
				const [selected] = await db
					.select({
						kind: buildDirectoryKindSelect(now),
						ready: buildNotarizationReadyEnpFilter(now),
					})
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, userId))
				expect({
					kind: selected?.kind,
					ready: selected?.ready,
					scCommissionStatus: row.scCommissionStatus,
					rollNo: row.rollNo,
					npnCommissionNo: row.npnCommissionNo,
				}).toEqual({
					kind: badge,
					ready: false,
					scCommissionStatus: row.scCommissionStatus,
					rollNo: row.rollNo,
					npnCommissionNo: row.npnCommissionNo,
				})
				expect(badge).toBe("lawyer")
			}
		} finally {
			await db.delete(enpProfiles).where(eq(enpProfiles.userId, userId))
			await db.delete(subOrgs).where(eq(subOrgs.id, orgId))
			await db.delete(users).where(eq(users.id, userId))
		}
	})
})

describe("directory firm audience", () => {
	it("hides firm ENPs from the public marketplace", () => {
		expect(resolveDirectoryFirmAudience(null)).toEqual({ mode: "marketplace" })
		expect(resolveDirectoryFirmAudience("  ")).toEqual({ mode: "marketplace" })
		const marketplace = render(buildDirectoryFirmScopeClause({ mode: "marketplace" }))
		expect(marketplace.inlined).toContain("personal")
		expect(marketplace.inlined).not.toContain("firm-1")
	})

	it("limits a joined client to that firm's ENPs", () => {
		expect(resolveDirectoryFirmAudience("firm-1")).toEqual({
			mode: "firm",
			subOrgId: "firm-1",
		})
		const firm = render(buildDirectoryFirmScopeClause({ mode: "firm", subOrgId: "firm-1" }))
		expect(firm.params).toContain("firm-1")
		expect(firm.inlined).toContain("firm_sub_org_id")
		expect(firm.inlined).toContain("sub_org_id")
		expect(firm.inlined).toContain("firm")
	})

	it("buildApprovedEnpFilter only matches an approved commission certificate", () => {
		const { inlined } = render(buildApprovedEnpFilter())
		expect(inlined).toBe(`"enp_profiles"."commission_certificate_status" = 'approved'`)
		expect(inlined).not.toContain("certified")
	})

	it("uses approved commission status and complete credentials, regardless of certificate ID", () => {
		const credentials = render(buildCompleteNotarialCredentialsFilter())
		expect(credentials.inlined).toContain('"enp_profiles"."roll_date" is not null')
		expect(credentials.inlined).toContain('"enp_profiles"."ptr_location"')
		expect(credentials.inlined).toContain('"enp_profiles"."ibp_chapter"')
		expect(credentials.inlined).toContain('"enp_profiles"."mcle_status" = \'newly_admitted\'')
		expect(credentials.inlined).toContain('"enp_profiles"."ulas_compliance"')

		const ready = render(buildNotarizationReadyEnpFilter())
		expect(ready.inlined).toContain(`"enp_profiles"."commission_certificate_status" = 'approved'`)
		expect(ready.inlined).toContain("course_completed_at")
		expect(ready.inlined).toContain("regexp_replace(")
		expect(ready.inlined).not.toContain("certificate_id")
		expect(ready.inlined).not.toContain("ADMIN-ENP")

		const directory = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(directory.inlined).not.toContain("ADMIN-ENP")
	})
})
