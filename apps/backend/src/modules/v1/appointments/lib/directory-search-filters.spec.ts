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
	resolveDirectoryFirmAudience,
} from "./directory-search-filters"

const dialect = new PgDialect()

function quoteLegacyLiteral(value: string): string {
	return `'${value.replace(/'/g, "''")}'`
}

function inlineParams(query: { sql: string; params: unknown[] }): string {
	let sqlText = query.sql
	query.params.forEach((param, index) => {
		const placeholder = `$${index + 1}`
		const literal = typeof param === "string" ? quoteLegacyLiteral(param) : String(param)
		sqlText = sqlText.replaceAll(placeholder, literal)
	})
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

	it("requires complete notarial credentials for ENP selection", () => {
		const lawyers = render(buildDirectorySearchWhereClause({ listing: "lawyers" }))
		expect(lawyers.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)

		const notaries = render(buildDirectorySearchWhereClause({ listing: "notaries" }))
		expect(notaries.inlined).toMatch(/roll_no|npn_commission_no|commission_valid_until/i)
		expect(notaries.inlined).toMatch(/ptr_location|ibp_chapter|mcle_period|ulas_compliance/i)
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
		expect(notarization.inlined).not.toContain("course_completed_at")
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
		expect(lawyers.inlined).toContain("not coalesce")
		expect(lawyers.inlined).toContain(`"enp_profiles"."commission_certificate_status" = 'approved'`)
		expect(lawyers.inlined).toMatch(/course_completed_at.*is not null/)
	})

	it("derives the directory kind from the lawyer-only filter", () => {
		const kind = render(buildDirectoryKindSelect())
		expect(kind.inlined).toContain("case when not coalesce")
		expect(kind.inlined).toContain(`"enp_profiles"."commission_certificate_status" = 'approved'`)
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
		expect(ready.inlined).toContain('"enp_profiles"."roll_date" is not null')
		expect(ready.inlined).not.toContain("certificate_id")

		const directory = render(buildDirectorySearchWhereClause({ purpose: "notarization" }))
		expect(directory.inlined).not.toContain("ADMIN-ENP")
	})
})

describe("directory ENP pool clause (T-014)", () => {
	it("keeps the single-firm clause when the pool is just the firm", () => {
		expect(resolveDirectoryFirmAudience("firm-1", ["firm-1"])).toEqual({
			mode: "firm",
			subOrgId: "firm-1",
		})
	})

	it("matches any firm in the pool, never personal ENPs", () => {
		const audience = resolveDirectoryFirmAudience("company", ["company", "dept"])
		expect(audience).toEqual({
			mode: "firm",
			subOrgId: "company",
			poolSubOrgIds: ["company", "dept"],
		})
		const query = dialect.sqlToQuery(buildDirectoryFirmScopeClause(audience) as SQL)
		expect(query.sql).toContain('"enp_profiles"."firm_sub_org_id" in ($1, $2)')
		expect(query.sql).toContain('"enp_profiles"."sub_org_id" in ($3, $4)')
		expect(query.sql).toContain(`"sub_orgs"."kind" = $5`)
		expect(query.params).toEqual(["company", "dept", "company", "dept", "firm"])
	})
})
