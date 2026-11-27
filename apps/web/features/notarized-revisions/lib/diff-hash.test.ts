import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { RevisionDiff } from "@repo/contracts"

import { revisionDiffHash, revisionDiffIsEmpty } from "./diff-hash"

const fixture = JSON.parse(
	readFileSync(
		join(
			__dirname,
			"../../../../../packages/contracts/src/modules/v1/notarized-revisions/revision-diff-hash.fixture.json"
		),
		"utf8"
	)
) as { diff: RevisionDiff; sha256: string }

describe("revisionDiffHash", () => {
	it("matches the server hash for the shared fixture", async () => {
		await expect(revisionDiffHash(fixture.diff)).resolves.toBe(fixture.sha256)
	})
})

describe("revisionDiffIsEmpty", () => {
	const empty: RevisionDiff = {
		...fixture.diff,
		affiants: [],
		sealCards: [],
		textOverlays: { added: 0, removed: 0, changed: 0 },
		system: [],
	}

	it("treats system-only rows as empty and admin edits as changes", () => {
		expect(revisionDiffIsEmpty(empty)).toBe(true)
		expect(
			revisionDiffIsEmpty({
				...empty,
				system: fixture.diff.system.filter(entry => entry.field !== "includeTextFields"),
			})
		).toBe(true)
		expect(revisionDiffIsEmpty(fixture.diff)).toBe(false)
	})
})
