import "@/test-support/signing-spec-env"

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { SCHEMA_SEAL_PLACEHOLDER } from "@/common/notarial/qlegal-notarial-render-adapter"

import {
	affiantRows,
	applyAffiantOverrides,
	computeRevisionDiff,
	parseRenderInput,
	revisionDiffHash,
	revisionDiffIsEmpty,
	serializeRenderInput,
	type SnapshotState,
} from "./render-snapshot"

function sampleRenderInput(): NotarialRenderInput {
	return {
		enp: {
			fullName: "Elena Cruz Santos",
			rollNumber: "ENP-88421",
			commissionNumber: "HOST-77",
			commissionValidUntil: "2028-12-31",
			ptrNumber: "PTR-HOST-1",
			ptrDate: "2026-01-15",
			ptrPlace: "Cebu City",
			ibpNumber: "IBP-HOST-1",
			ibpDate: "2026-01-15",
			ibpChapter: "Cebu",
			email: "elena@notario.example",
			businessAddress: "1 Host Street, Cebu",
			mcleComplianceNumber: "MCLE-HOST-1",
			mcleComplianceDate: "2026-01-15",
			ulasCompliance: null,
			signatureImage: null,
		},
		enb: {
			docNo: 14,
			pageNo: 2,
			book: "IX",
			series: "MMXXVI",
			display: "Doc 14 / Page 2 / Book IX / Series MMXXVI",
		},
		edst: {
			status: "PAID",
			reference: "BIR-REF-7781",
			amount: "PHP 75.00",
			paidAt: new Date("2026-04-15T02:00:00Z"),
			dsCode: "DS2114",
			docType: "Special Power",
			stamps: [
				{ amount: "PHP 30.00", dsCode: "DS2114" },
				{ amount: "PHP 45.00", dsCode: "DS0100" },
			],
		},
		affiants: [
			{
				fullName: "Pedro Alvarez",
				competentEvidence: {
					idType: "Driver License",
					idNumber: "DL-100",
					issuedOn: "2019-03-01",
					issuedPlace: "Cebu",
				},
			},
			{
				fullName: "Rosa Villanueva",
				competentEvidence: {
					idType: "UMID",
					idNumber: "UM-200",
					issuedOn: "2018-07-12",
					issuedPlace: "Davao",
				},
			},
		],
		actType: "ACKNOWLEDGMENT",
		clauseText: { acknowledgment: "HOST CLAUSE: acknowledged before the officer." },
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: SCHEMA_SEAL_PLACEHOLDER,
		notarizedAt: new Date("2026-04-15T02:00:00Z"),
		ipLocation: "Cebu City",
		mode: "IEN",
	} as NotarialRenderInput
}

function base(overrides: Partial<SnapshotState> = {}): SnapshotState {
	return {
		input: sampleRenderInput(),
		sealCards: {},
		textOverlays: [],
		fieldTextRendered: false,
		...overrides,
	}
}

const NO_CHANGES = { affiants: [], sealCards: {}, textOverlays: [] }

describe("T-015 render snapshot", () => {
	it("round-trips the render input through JSON (dates restored, seal placeholder re-attached)", () => {
		const input = sampleRenderInput()
		const stored = JSON.parse(JSON.stringify(serializeRenderInput(input)))
		expect(stored.sealImage).toBeUndefined()
		expect(typeof stored.notarizedAt).toBe("string")
		const parsed = parseRenderInput(stored)
		expect(parsed.notarizedAt.toISOString()).toBe(input.notarizedAt.toISOString())
		expect(parsed.edst.paidAt?.toISOString()).toBe("2026-04-15T02:00:00.000Z")
		expect(parsed.edst.stamps).toEqual([
			{ amount: "PHP 30.00", dsCode: "DS2114" },
			{ amount: "PHP 45.00", dsCode: "DS0100" },
		])
		expect(parsed.sealImage).toBe(SCHEMA_SEAL_PLACEHOLDER)
		expect(affiantRows(parsed)).toEqual(affiantRows(input))
		expect(parsed.enb).toEqual(input.enb)
	})

	it("refuses an empty snapshot", () => {
		expect(() => parseRenderInput(null)).toThrow()
	})

	it("edits existing signer rows only and leaves everything else as printed", () => {
		const input = sampleRenderInput()
		const next = applyAffiantOverrides(input, [
			{ index: 1, fullName: "Rosa M. Villanueva", idNumber: "UM-201" },
		])
		expect(next.affiants).toHaveLength(2)
		expect(next.affiants[0]).toEqual(input.affiants[0])
		expect(next.affiants[1]!.fullName).toBe("Rosa M. Villanueva")
		expect(next.affiants[1]!.competentEvidence.idNumber).toBe("UM-201")
		expect(next.affiants[1]!.competentEvidence.idType).toBe("UMID")
		expect(next.enp).toEqual(input.enp)
		expect(input.affiants[1]!.fullName).toBe("Rosa Villanueva")
	})

	it("refuses a signer row that does not exist", () => {
		expect(() =>
			applyAffiantOverrides(sampleRenderInput(), [{ index: 5, fullName: "Nobody" }])
		).toThrow(RangeError)
	})

	it("an unchanged draft has an empty diff", () => {
		const diff = computeRevisionDiff({ base: base(), overrides: NO_CHANGES })
		expect(revisionDiffIsEmpty(diff)).toBe(true)
	})

	it("diffs signer fields, seal cards and text boxes in a stable order", () => {
		const overlay = {
			id: "7f1c1f43-58c4-4f5f-9b6e-111111111111",
			page: 1,
			x: 10,
			y: 10,
			width: 100,
			height: 20,
			text: "Initialled",
			fontSize: 10,
		}
		const overrides = {
			affiants: [{ index: 0, fullName: "Pedro Álvarez" }],
			sealCards: { "3": { x: 20, y: 30 }, "2": { x: 36.504, y: 700 } },
			textOverlays: [overlay],
		}
		const diff = computeRevisionDiff({ base: base(), overrides })
		expect(diff.affiants).toEqual([
			{ index: 0, field: "fullName", before: "Pedro Alvarez", after: "Pedro Álvarez" },
		])
		expect(diff.sealCards.map(card => card.page)).toEqual([2, 3])
		expect(diff.sealCards[0]!.after).toEqual({ x: 36.5, y: 700 })
		expect(diff.textOverlays).toMatchObject({ added: 1, removed: 0, changed: 0 })
		expect(diff.textOverlays.items?.map(item => [item.change, item.after?.text])).toEqual([
			["added", "Initialled"],
		])
		expect(revisionDiffIsEmpty(diff)).toBe(false)

		const reordered = computeRevisionDiff({
			base: base(),
			overrides: { ...overrides, sealCards: { "2": { x: 36.504, y: 700 }, "3": { x: 20, y: 30 } } },
		})
		expect(revisionDiffHash(reordered)).toBe(revisionDiffHash(diff))
	})

	it("counts removed and changed text boxes against the base version", () => {
		const a = {
			id: "7f1c1f43-58c4-4f5f-9b6e-aaaaaaaaaaaa",
			page: 1,
			x: 10,
			y: 10,
			width: 100,
			height: 20,
			text: "A",
			fontSize: 10,
		}
		const b = { ...a, id: "7f1c1f43-58c4-4f5f-9b6e-bbbbbbbbbbbb", text: "B" }
		const diff = computeRevisionDiff({
			base: base({ textOverlays: [a, b] }),
			overrides: { ...NO_CHANGES, textOverlays: [{ ...a, text: "A2" }] },
		})
		expect(diff.textOverlays).toMatchObject({ added: 0, removed: 1, changed: 1 })
		// L2: the overlay text itself is in the diff (and so in confirmDiffHash and the audit).
		expect(diff.textOverlays.items).toEqual([
			{
				id: a.id,
				change: "changed",
				before: { page: 1, x: 10, y: 10, width: 100, height: 20, text: "A", fontSize: 10 },
				after: { page: 1, x: 10, y: 10, width: 100, height: 20, text: "A2", fontSize: 10 },
			},
			{
				id: b.id,
				change: "removed",
				before: { page: 1, x: 10, y: 10, width: 100, height: 20, text: "B", fontSize: 10 },
				after: null,
			},
		])
		const otherText = computeRevisionDiff({
			base: base({ textOverlays: [a, b] }),
			overrides: { ...NO_CHANGES, textOverlays: [{ ...a, text: "A3" }] },
		})
		expect(otherText.textOverlays).toMatchObject({ added: 0, removed: 1, changed: 1 })
		expect(revisionDiffHash(otherText)).not.toBe(revisionDiffHash(diff))
	})

	it("a system-only NRID refresh is not an admin edit; opting into text fields is", () => {
		const system = [{ field: "notarialRegistryId", before: "OLD", after: "NEW" }]
		expect(
			revisionDiffIsEmpty(computeRevisionDiff({ base: base(), overrides: NO_CHANGES, system }))
		).toBe(true)
		const withText = computeRevisionDiff({
			base: base(),
			overrides: { ...NO_CHANGES, includeTextFields: true },
		})
		expect(withText.system).toContainEqual({
			field: "includeTextFields",
			before: "false",
			after: "true",
		})
		expect(revisionDiffIsEmpty(withText)).toBe(false)
	})

	it("hashes the canonical diff exactly like the web confirm dialog (shared fixture)", () => {
		const fixture = JSON.parse(
			readFileSync(
				join(
					__dirname,
					"../../../../../../../packages/contracts/src/modules/v1/notarized-revisions/revision-diff-hash.fixture.json"
				),
				"utf8"
			)
		)
		expect(revisionDiffHash(fixture.diff)).toBe(fixture.sha256)
	})

	it("T-015b: hashes a certificate diff like the web (shared fixture); old hashes unchanged", () => {
		const fixture = JSON.parse(
			readFileSync(
				join(
					__dirname,
					"../../../../../../../packages/contracts/src/modules/v1/notarized-revisions/revision-diff-hash-certificate.fixture.json"
				),
				"utf8"
			)
		)
		expect(revisionDiffHash(fixture.diff)).toBe(fixture.sha256)
		const { certificate: _certificate, ...withoutCertificate } = fixture.diff
		expect(revisionDiffHash({ ...withoutCertificate, certificate: undefined })).toBe(
			revisionDiffHash(withoutCertificate)
		)
	})
})
