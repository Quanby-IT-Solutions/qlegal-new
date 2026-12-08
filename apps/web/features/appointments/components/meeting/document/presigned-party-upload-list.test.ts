import { describe, expect, it } from "vitest"

import { defaultLiveSignerUserIds } from "./presigned-party"

const enp = { userId: "enp", role: "enp" as const }
const client = { userId: "client", role: "client" as const }

const requesterOnlyClient = { ...client, documentUploaderRequesterOnly: true }

describe("defaultLiveSignerUserIds with the upload list", () => {
	it("preselects the ENP plus the signers listed on this document's upload", () => {
		const participants = [
			enp,
			{ ...client, onUploadList: true },
			{ userId: "ben", role: "guest_signer" as const, onUploadList: true },
			{ userId: "other", role: "guest_signer" as const },
		]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp" })).toEqual([
			"enp",
			"client",
			"ben",
		])
	})

	it("leaves pending invitees unselected", () => {
		const participants = [
			enp,
			{ userId: "pending", role: "guest_signer" as const, onUploadList: true, pendingJoin: true },
		]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp" })).toEqual(["enp"])
	})

	it("respects this document's signer cap", () => {
		const participants = [
			enp,
			{ ...client, onUploadList: true },
			{ userId: "ben", role: "guest_signer" as const, onUploadList: true },
		]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp", maxSignerCount: 2 })).toEqual(
			["enp", "client"]
		)
	})

	it("only-me document: just the ENP and the uploader", () => {
		const participants = [
			enp,
			{ ...client, onUploadList: true, documentOnlyMe: true },
			{ userId: "ben", role: "guest_signer" as const, documentOnlyMe: true },
		]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp" })).toEqual(["enp", "client"])
	})

	it("requester-only uploader is not preselected (not on the upload list)", () => {
		const participants = [
			enp,
			client,
			{ userId: "ben", role: "guest_signer" as const, onUploadList: true },
		]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp" })).toEqual(["enp", "ben"])
	})

	it("drops a requester-only uploader even when saved rows include them", () => {
		expect(
			defaultLiveSignerUserIds({
				participants: [enp, requesterOnlyClient, { userId: "ben", role: "guest_signer" }],
				enpUserId: "enp",
				existingUserIds: ["client", "ben"],
			})
		).toEqual(["ben", "enp"])
	})

	it("keeps existing rows and the ENP-only default without an upload list", () => {
		const participants = [enp, client, { userId: "ben", role: "guest_signer" as const }]
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp" })).toEqual(["enp"])
		expect(
			defaultLiveSignerUserIds({
				participants: [...participants, { userId: "x", role: "guest_signer", onUploadList: true }],
				enpUserId: "enp",
				existingUserIds: ["client"],
			})
		).toEqual(["client", "enp"])
	})
})
