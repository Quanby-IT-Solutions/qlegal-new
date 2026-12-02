import { meetingSignatureRequests, quicksignSigners, signingDocumentFields } from "@repo/db/schema"

import { relinkMeetingSignerEmail } from "./relink-meeting-signer-email"

const writes: { table: unknown; values: Record<string, unknown> }[] = []
let responses: unknown[][] = []
const reader = () => {
	const result = responses.shift() ?? []
	const chain = {
		from: () => chain,
		where: () => chain,
		limit: () => chain,
		then: (resolve: (value: unknown[]) => void) => resolve(result),
	}
	return chain
}
const tx = {
	select: () => reader(),
	update: (table: unknown) => ({
		set: (values: Record<string, unknown>) => ({
			where: async () => {
				writes.push({ table, values })
			},
		}),
	}),
	insert: (table: unknown) => ({
		values: (values: Record<string, unknown>) => ({
			onConflictDoNothing: async () => {
				writes.push({ table, values })
			},
		}),
	}),
	delete: (table: unknown) => ({
		where: async () => {
			writes.push({ table, values: { deleted: true } })
		},
	}),
}
jest.mock("@/common/database/database.client", () => ({ db: { select: () => reader() } }))
jest.mock("../../qsign-signing/qsign-signing.lock", () => ({
	lockProjectsAfterCeremony: async () => {},
	runSigningTransaction: async (
		_scope: unknown,
		_options: unknown,
		callback: (value: typeof tx) => Promise<void>
	) => callback(tx),
}))

const slot = {
	id: "slot-2",
	userId: "typo-user",
	email: "typo@example.com",
	role: "principal",
	sequenceOrder: 2,
	accessGeneration: 1,
	signedAt: null,
}
const correction = { oldEmail: "typo@example.com", newEmail: "correct@example.com" }
beforeEach(() => {
	writes.length = 0
	responses = []
})

describe("corrected meeting signer identity", () => {
	it("moves the pending request and plotted fields to the corrected account, retaining signing order", async () => {
		responses = [
			[{ id: "project", documentId: "document" }],
			[slot],
			[{ id: "correct-user" }],
			[],
			[{ signedAt: null }],
			[{ id: "request-2", status: "pending", signingOrder: 2 }],
		]
		await relinkMeetingSignerEmail("appointment", undefined, correction)
		expect(writes.find(write => write.table === quicksignSigners)?.values).toMatchObject({
			userId: "correct-user",
			email: correction.newEmail,
			accessGeneration: 2,
			inviteTokenHash: null,
		})
		expect(writes.find(write => write.table === signingDocumentFields)?.values).toMatchObject({
			signerUserId: "correct-user",
			quicksignSignerId: null,
		})
		expect(writes.find(write => write.table === meetingSignatureRequests)?.values).toMatchObject({
			signerUserId: "correct-user",
		})
		expect(
			writes.find(write => write.table === meetingSignatureRequests)?.values
		).not.toHaveProperty("signingOrder")
	})
	it("links an unclaimed corrected slot when its account becomes available", async () => {
		responses = [
			[{ id: "project", documentId: "document" }],
			[{ ...slot, userId: null, email: correction.newEmail }],
			[{ id: "correct-user" }],
			[],
			[{ signedAt: null }],
		]
		await relinkMeetingSignerEmail("appointment", "document")
		expect(writes.find(write => write.table === meetingSignatureRequests)?.values).toMatchObject({
			signerUserId: "correct-user",
			signingOrder: 2,
			status: "pending",
		})
	})
	it("never reassigns a signed request", async () => {
		responses = [
			[{ id: "project", documentId: "document" }],
			[slot],
			[{ id: "correct-user" }],
			[],
			[],
			[{ id: "request-2", status: "signed" }],
		]
		await expect(
			relinkMeetingSignerEmail("appointment", undefined, correction)
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(writes).toEqual([])
	})
	it("refuses to merge two signer identities", async () => {
		responses = [
			[{ id: "project", documentId: "document" }],
			[slot],
			[{ id: "correct-user" }],
			[{ id: "another-slot" }],
		]
		await expect(
			relinkMeetingSignerEmail("appointment", undefined, correction)
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(writes).toEqual([])
	})
})
