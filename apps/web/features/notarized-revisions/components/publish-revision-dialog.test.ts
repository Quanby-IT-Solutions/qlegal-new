import { describe, expect, it } from "vitest"

import type { RevisionDiff } from "@repo/contracts"

import { CERT_STATE } from "../lib/certificate-fixture"
import { recordsThatWillDiffer } from "./publish-revision-dialog"

const base: RevisionDiff = {
	affiants: [],
	sealCards: [],
	textOverlays: { added: 0, removed: 0, changed: 0 },
	system: [],
}

describe("T-015b Records that will now differ", () => {
	it("lists the SC record only for act type or wording on a synced act, never ENB numbers", () => {
		const lines = recordsThatWillDiffer(
			{
				...base,
				certificate: [
					{
						key: "actType",
						section: "act",
						label: "Act type",
						tier: "record",
						before: "ACKNOWLEDGMENT",
						after: "JURAT",
					},
					{
						key: "enp.fullName",
						section: "notary",
						label: "ENP name",
						tier: "record",
						before: "Elena Cruz Santos",
						after: "Elena C. Santos",
						records: [{ record: "enp_profile", value: "Elena Cruz Santos" }],
					},
				],
			},
			CERT_STATE
		)
		expect(lines[0]).toBe("Notarial Book: act type (Acknowledgment).")
		expect(lines[1]).toMatch(
			/^Supreme Court record: act type\. .*NRN NRN-2026-0001.*SC record differs/
		)
		expect(lines[2]).toBe("ENP profile: ENP name. The profile itself is not changed.")
		expect(lines.join(" ")).not.toMatch(/Doc\. No|Page No|Book No|Series/)
	})

	it("a roll or name change alone never mentions the Supreme Court record", () => {
		const lines = recordsThatWillDiffer(
			{
				...base,
				certificate: [
					{
						key: "enp.fullName",
						section: "notary",
						label: "ENP name",
						tier: "record",
						before: "a",
						after: "b",
						records: [{ record: "enp_profile", value: "a" }],
					},
				],
			},
			CERT_STATE
		)
		expect(lines.join(" ")).not.toContain("Supreme Court")
		expect(recordsThatWillDiffer(base, CERT_STATE)).toEqual([])
	})
})
