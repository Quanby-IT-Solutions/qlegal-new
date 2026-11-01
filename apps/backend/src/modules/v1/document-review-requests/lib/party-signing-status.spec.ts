import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"

import { assertPartySigningStatuses } from "./party-signing-status"

const migrationSql = readFileSync(
	join(
		__dirname,
		"../../../../../../../packages/db/src/migrations/20261031170000_party_signing_status/migration.sql"
	),
	"utf8"
)

function badRequestMessage(run: () => void): string {
	try {
		run()
	} catch (error) {
		if (error instanceof ORPCError) {
			expect(error.code).toBe("BAD_REQUEST")
			return error.message
		}
		throw error
	}
	throw new Error("expected BAD_REQUEST")
}

describe("assertPartySigningStatuses", () => {
	const preSignedParty = { signingStatus: "pre_signed" as const }
	const toSignParty = { signingStatus: "to_sign" as const }

	it("requires pre_signed or to_sign for every party on a pre-signed multi-party upload", () => {
		expect(() =>
			assertPartySigningStatuses({
				mode: "pre_signed",
				partyStructure: "multiple",
				parties: [preSignedParty, toSignParty],
			})
		).not.toThrow()

		expect(
			badRequestMessage(() =>
				assertPartySigningStatuses({
					mode: "pre_signed",
					partyStructure: "multiple",
					parties: [preSignedParty, { signingStatus: null }],
				})
			)
		).toBe("Party 2: signing status must be pre_signed or to_sign.")

		expect(
			badRequestMessage(() =>
				assertPartySigningStatuses({
					mode: "pre_signed",
					partyStructure: "multiple",
					parties: [{ signingStatus: "already" }],
				})
			)
		).toBe("Party 1: signing status must be pre_signed or to_sign.")
	})

	it("ignores a missing status on every other flow and still rejects an invalid value", () => {
		expect(() =>
			assertPartySigningStatuses({
				mode: "pre_signed",
				partyStructure: "individual",
				parties: [{ signingStatus: null }],
			})
		).not.toThrow()
		expect(() =>
			assertPartySigningStatuses({
				mode: "live",
				partyStructure: "multiple",
				parties: [{ signingStatus: null }],
			})
		).not.toThrow()
		expect(
			badRequestMessage(() =>
				assertPartySigningStatuses({
					mode: "live",
					partyStructure: "individual",
					parties: [{ signingStatus: "nope" }],
				})
			)
		).toBe("Party 1: signing status must be pre_signed or to_sign.")
	})

	it("records a nullable signingStatus on existing party rows and skips non-objects", () => {
		expect(migrationSql).toMatch(/signingStatus/)
		expect(migrationSql).toMatch(/jsonb_typeof\(party\.value\) <> 'object'/)
		expect(migrationSql).toMatch(/'\{\"signingStatus\": null\}'::jsonb/)
		expect(migrationSql).toMatch(
			/jsonb_typeof\(party\.value\) = 'object'\s+AND NOT \(party\.value \? 'signingStatus'\)/
		)
		expect(migrationSql).not.toMatch(/ADD COLUMN/)
		expect(migrationSql).not.toMatch(/\bDROP\b/)
	})
})

describe("assertPartySigningStatuses on a hybrid document", () => {
	it("requires IEN or REN for every signer", () => {
		expect(() =>
			assertPartySigningStatuses({
				mode: "live",
				partyStructure: "multiple",
				notarizationMode: "hybrid",
				parties: [{ appearanceMode: "in_person" }, { appearanceMode: "remote" }],
			})
		).not.toThrow()
		expect(
			badRequestMessage(() =>
				assertPartySigningStatuses({
					mode: "live",
					partyStructure: "multiple",
					notarizationMode: "hybrid",
					parties: [{ appearanceMode: "in_person" }, { appearanceMode: null }],
				})
			)
		).toBe("Party 2: choose IEN or REN for this signer on a hybrid document.")
	})

	it("ignores signer modes on an IEN or REN document", () => {
		expect(() =>
			assertPartySigningStatuses({
				mode: "live",
				partyStructure: "multiple",
				notarizationMode: "remote",
				parties: [{}, {}],
			})
		).not.toThrow()
	})
})
