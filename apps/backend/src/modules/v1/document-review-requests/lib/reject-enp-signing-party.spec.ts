import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"

import { assertNoEnpSigningPartyRoles } from "./reject-enp-signing-party"

const migrationSql = readFileSync(
	join(
		__dirname,
		"../../../../../../../packages/db/src/migrations/20261031160000_signing_party_enp_to_witness/migration.sql"
	),
	"utf8"
)

function badRequest(run: () => void): { code: string; message: string } {
	try {
		run()
	} catch (error) {
		if (error instanceof ORPCError) return { code: String(error.code), message: error.message }
		throw error
	}
	throw new Error("expected BAD_REQUEST")
}

describe("party role enp", () => {
	it("returns BAD_REQUEST when a create or update payload names role enp", () => {
		const created = badRequest(() =>
			assertNoEnpSigningPartyRoles({
				documents: [
					{
						signingDetails: {
							parties: [
								{ role: "client" },
								{ role: "enp", name: "Atty. Ana Reyes", email: "ana@example.com" },
							],
						},
					},
				],
			})
		)
		expect(created.code).toBe("BAD_REQUEST")
		expect(created.message).toBe("Party role must be client or witness.")

		const updated = badRequest(() =>
			assertNoEnpSigningPartyRoles({
				documentSigningDetails: {
					parties: [{ name: "Maria Santos" }, { role: "enp", email: "ana@example.com" }],
				},
			})
		)
		expect(updated.code).toBe("BAD_REQUEST")
	})

	it("allows client and witness", () => {
		expect(() =>
			assertNoEnpSigningPartyRoles({
				documentSigningDetails: {
					parties: [{ role: "client", name: "Ana Reyes", email: "ana@example.com" }],
				},
				documents: [
					{
						signingDetails: {
							parties: [{}, { role: "witness", name: "Ben Cruz", email: "ben@example.com" }],
						},
					},
				],
			})
		).not.toThrow()
	})
})

describe("signing party enp to witness migration", () => {
	const statements = migrationSql
		.split("\n")
		.filter(line => !line.trimStart().startsWith("--"))
		.join("\n")

	it("rewrites role enp to witness and keeps name and email on the same party object", () => {
		expect(statements).toContain('UPDATE "document_review_request_files"')
		expect(statements).toContain('"client_signing_details"')
		expect(statements).toContain("jsonb_set(party.value, '{role}', '\"witness\"'::jsonb)")
		expect(statements).toContain("party.value->>'role' = 'enp'")
		expect(statements).toContain("party->>'role' = 'enp'")
		expect(statements).not.toMatch(/->>'name'/)
		expect(statements).not.toMatch(/->>'email'/)
		expect(statements).not.toMatch(/\bDROP\b/i)
		expect(statements).not.toMatch(/ALTER\s+TYPE/i)
		expect(statements).not.toMatch(/\bDELETE\s+FROM\b/i)
	})
})
