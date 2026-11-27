import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"

import { DocumentVerificationVerifiedSchema } from "../qsign-document-access/qsign-document-verification.schema.js"
import { isOperationsAdminPathAllowed } from "../shared/capabilities.js"
import { notarizedRevisionsContract } from "./notarized-revisions.contract.js"
import {
	canonicalRevisionDiffJson,
	PublishRevisionInputSchema,
	RevisionDiffSchema,
	RevisionOverridesSchema,
	type RevisionDiff,
} from "./notarized-revisions.schema.js"

const DIFF: RevisionDiff = {
	affiants: [{ index: 0, field: "idNumber", before: "", after: "N1234567" }],
	sealCards: [{ page: 2, before: null, after: { x: 10, y: 20 } }],
	textOverlays: { added: 2, removed: 0, changed: 0 },
	system: [{ field: "notarialRegistryId", before: null, after: "NRID-1" }],
}

describe("T-015 notarized revisions contract", () => {
	it("canonical diff JSON sorts keys at every depth and is stable", () => {
		const shuffled = {
			system: DIFF.system,
			textOverlays: { changed: 0, removed: 0, added: 2 },
			sealCards: [{ after: { y: 20, x: 10 }, before: null, page: 2 }],
			affiants: [{ after: "N1234567", before: "", field: "idNumber", index: 0 }],
		}
		expect(canonicalRevisionDiffJson(shuffled)).toBe(canonicalRevisionDiffJson(DIFF))
		expect(canonicalRevisionDiffJson(DIFF)).toBe(
			'{"affiants":[{"after":"N1234567","before":"","field":"idNumber","index":0}],"sealCards":[{"after":{"x":10,"y":20},"before":null,"page":2}],"system":[{"after":"NRID-1","before":null,"field":"notarialRegistryId"}],"textOverlays":{"added":2,"changed":0,"removed":0}}'
		)
		// Shared fixture with the web diff-hash test.
		expect(createHash("sha256").update(canonicalRevisionDiffJson(DIFF)).digest("hex")).toMatch(
			/^[0-9a-f]{64}$/
		)
	})

	it("seal card page keys are 1-based page numbers (no 0, no leading zeros)", () => {
		const at = { x: 1, y: 1 }
		expect(RevisionOverridesSchema.safeParse({ sealCards: { "1": at, "12": at } }).success).toBe(
			true
		)
		for (const key of ["0", "01", "-1", "1.5", ""]) {
			expect(RevisionOverridesSchema.safeParse({ sealCards: { [key]: at } }).success).toBe(false)
		}
	})

	it("the diff keeps per-overlay text detail", () => {
		const item = {
			id: "4f1c4c55-0e44-4a43-a0a3-2a3fd0a3d001",
			change: "added" as const,
			before: null,
			after: { page: 1, x: 1, y: 2, width: 30, height: 12, text: "Corrected", fontSize: 11 },
		}
		const parsed = RevisionDiffSchema.parse({
			...DIFF,
			textOverlays: { ...DIFF.textOverlays, items: [item] },
		})
		expect(parsed.textOverlays.items).toEqual([item])
		expect(canonicalRevisionDiffJson(parsed)).toContain('"text":"Corrected"')
	})

	it("overrides reject non-finite coordinates, bad fonts and certificate-free limits", () => {
		const base = {
			id: "4f1c4c55-0e44-4a43-a0a3-2a3fd0a3d001",
			page: 1,
			x: 1,
			y: 1,
			width: 10,
			height: 10,
			text: "hi",
		}
		expect(RevisionOverridesSchema.safeParse({ textOverlays: [base] }).success).toBe(true)
		expect(
			RevisionOverridesSchema.safeParse({
				textOverlays: [{ ...base, x: Number.POSITIVE_INFINITY }],
			}).success
		).toBe(false)
		expect(
			RevisionOverridesSchema.safeParse({ textOverlays: [{ ...base, fontSize: 30 }] }).success
		).toBe(false)
		expect(
			RevisionOverridesSchema.safeParse({ sealCards: { "2": { x: Number.NaN, y: 0 } } }).success
		).toBe(false)
		expect(RevisionOverridesSchema.safeParse({ sealCards: { a: { x: 0, y: 0 } } }).success).toBe(
			false
		)
		expect(
			RevisionOverridesSchema.safeParse({
				textOverlays: Array.from({ length: 51 }, () => base),
			}).success
		).toBe(false)
	})

	it("publish requires a 10-1000 character trimmed reason and a sha256 diff hash", () => {
		const input = {
			revisionId: "r1",
			draftVersion: 1,
			reason: "  ID number was mistyped  ",
			expectedBaseAccessId: "a1",
			confirmDiffHash: "a".repeat(64),
		}
		expect(PublishRevisionInputSchema.parse(input).reason).toBe("ID number was mistyped")
		expect(PublishRevisionInputSchema.safeParse({ ...input, reason: "   short   " }).success).toBe(
			false
		)
		expect(
			PublishRevisionInputSchema.safeParse({ ...input, reason: "x".repeat(1001) }).success
		).toBe(false)
		expect(PublishRevisionInputSchema.safeParse({ ...input, confirmDiffHash: "xyz" }).success).toBe(
			false
		)
	})

	it("routes live under /admin/notarized-documents and are not on the Operations Admin allow-list", () => {
		for (const procedure of Object.values(notarizedRevisionsContract)) {
			const path = (procedure as unknown as { "~orpc": { route: { path: string } } })["~orpc"].route
				.path
			expect(path.startsWith("/admin/notarized-documents")).toBe(true)
		}
		expect(isOperationsAdminPathAllowed("/admin/notarized-documents")).toBe(false)
		expect(isOperationsAdminPathAllowed("/admin/notarized-documents/p1/edit")).toBe(false)
	})

	it("public verification accepts a revision block without any reason field", () => {
		const revision = {
			number: 1,
			originalCode: "QS-AAAAA-BBBBB",
			supersededAt: null,
			supersededByCode: null,
			currentCode: null,
			issuedAt: "2026-11-27T00:00:00.000Z",
		}
		const shape = DocumentVerificationVerifiedSchema.shape.revision.unwrap().unwrap().shape
		expect(Object.keys(shape)).not.toContain("reason")
		expect(DocumentVerificationVerifiedSchema.shape.revision.parse(revision)).toEqual(revision)
	})
})
