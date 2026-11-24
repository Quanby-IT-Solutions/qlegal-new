import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	canVoidRegistryAct,
	isVoidRegistryAct,
	meetingSyncCompletionPatch,
	partitionVoidRegistryActs,
	REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE,
	shouldScSyncAfterMeetingSync,
} from "./registry-act-void-guard"

const MID = "Meeting still in progress"

describe("QUA-220 registry act void guard", () => {
	describe("canVoidRegistryAct", () => {
		it("allows void only for completed entries", () => {
			expect(canVoidRegistryAct({ completionStatus: "completed" })).toBe(true)
			expect(canVoidRegistryAct({ completionStatus: "incomplete" })).toBe(false)
			expect(canVoidRegistryAct({ completionStatus: "void" })).toBe(false)
			expect(canVoidRegistryAct({ completionStatus: null })).toBe(false)
		})
	})

	describe("meetingSyncCompletionPatch", () => {
		it("keeps an existing void row void when publishing to the notarial book", () => {
			const patch = meetingSyncCompletionPatch(
				{ completionStatus: "void", incompleteReason: null },
				true,
				MID
			)
			expect(patch).toEqual({})
			expect(patch).not.toHaveProperty("completionStatus")
			expect(patch).not.toHaveProperty("voidReason")
		})

		it("keeps an existing void row void mid-session", () => {
			expect(meetingSyncCompletionPatch({ completionStatus: "void" }, false, MID)).toEqual({})
		})

		it("still completes a non-void row on publish", () => {
			for (const completionStatus of ["completed", "incomplete"] as const) {
				expect(meetingSyncCompletionPatch({ completionStatus }, true, MID)).toEqual({
					completionStatus: "completed",
					incompleteReason: null,
					incompleteCircumstances: null,
				})
			}
		})

		it("preserves an already-completed row mid-session (sealed multi-doc acts)", () => {
			expect(
				meetingSyncCompletionPatch(
					{ completionStatus: "completed", incompleteReason: " " },
					false,
					MID
				)
			).toEqual({})
		})

		it("marks a non-void incomplete row incomplete mid-session, keeping its reason", () => {
			expect(
				meetingSyncCompletionPatch(
					{ completionStatus: "incomplete", incompleteReason: "Signer left" },
					false,
					MID
				)
			).toEqual({ completionStatus: "incomplete", incompleteReason: "Signer left" })
		})
	})

	describe("shouldScSyncAfterMeetingSync", () => {
		it("never re-submits a void row to the SC", () => {
			expect(shouldScSyncAfterMeetingSync({ completionStatus: "void" }, true)).toBe(false)
			expect(shouldScSyncAfterMeetingSync({ completionStatus: "void" }, false)).toBe(false)
		})

		it("syncs published non-void rows only", () => {
			expect(shouldScSyncAfterMeetingSync({ completionStatus: "completed" }, true)).toBe(true)
			expect(shouldScSyncAfterMeetingSync({ completionStatus: "completed" }, false)).toBe(false)
		})
	})

	describe("partitionVoidRegistryActs", () => {
		it("keeps void rows out of duplicate handling", () => {
			const voided = { id: "doc7", completionStatus: "void" }
			const done = { id: "doc8", completionStatus: "completed" }
			const pending = { id: "x", completionStatus: "incomplete" }
			const { voidRows, dedupable } = partitionVoidRegistryActs([voided, done, pending])
			expect(voidRows).toEqual([voided])
			expect(dedupable).toEqual([done, pending])
			expect(isVoidRegistryAct(voided)).toBe(true)
			expect(isVoidRegistryAct(done)).toBe(false)
		})
	})

	describe("RegistryService wiring", () => {
		const source = readFileSync(join(__dirname, "..", "registry.service.ts"), "utf8")

		function methodSource(start: string, nextMethod: string): string {
			const from = source.indexOf(start)
			const to = source.indexOf(nextMethod, from + 1)
			expect(from).toBeGreaterThan(-1)
			expect(to).toBeGreaterThan(from)
			return source.slice(from, to)
		}

		it("syncActsFromEndedMeeting keeps void at both update sites and skips SC sync for void", () => {
			const method = methodSource("async syncActsFromEndedMeeting(", "\n\tasync ")
			for (const row of ["existingAct", "existingBeforeInsert"]) {
				expect(method).toMatch(
					new RegExp(`meetingSyncCompletionPatch\\(\\s*${row},\\s*publishToNotarialBook`)
				)
				expect(method).toMatch(
					new RegExp(`shouldScSyncAfterMeetingSync\\(${row}, publishToNotarialBook\\)`)
				)
			}
			// No unconditional "completed" overwrite of an existing row is left.
			expect(method).not.toMatch(/\?\s*\{\s*completionStatus: "completed" as const/)
		})

		it("voidAct and client void requests require a completed entry", () => {
			const voidAct = methodSource(
				"async voidAct(",
				"private async notifyDocumentVoided("
			)
			expect(voidAct).toContain("canVoidRegistryAct(loaded.row)")
			expect(voidAct).toContain("REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE")

			const requestVoid = methodSource(
				"async requestVoidForClientDocument(",
				"async resolveNotarialBookStampForDoconchain("
			)
			expect(requestVoid).toContain("canVoidRegistryAct(act)")
			expect(requestVoid).toContain("REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE")
			expect(REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE).toMatch(/completed/i)
		})

		it("dedupe and consolidation set void rows aside", () => {
			const dedupe = methodSource(
				"private dedupeRegistryActRows(",
				"private mergeDuplicateRegistryActFields("
			)
			expect(dedupe).toContain("partitionVoidRegistryActs(rows)")
			expect(dedupe).toContain("...voidRows")

			const consolidate = methodSource(
				"private async consolidateDuplicateRegistryActs(",
				"private async purgeUnresolvedDoconchainStampActs("
			)
			expect(consolidate).toContain("partitionVoidRegistryActs(rows)")
			expect(consolidate).toContain("for (const row of dedupable)")
		})
	})
})
