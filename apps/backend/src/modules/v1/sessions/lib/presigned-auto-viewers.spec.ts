import { resolvePresignedAutoViewerUserIds } from "./presigned-auto-viewers"

describe("resolvePresignedAutoViewerUserIds", () => {
	const uploadPreSigned = [
		{ email: "clarence@yopmail.com", role: "principal" as const },
		{ email: "witness@example.com", role: "witness" as const },
	]

	it("enrolls upload pre_signed parties resolved by email lookup", () => {
		const result = resolvePresignedAutoViewerUserIds({
			uploadPreSignedParties: uploadPreSigned,
			toSignEmails: new Set(),
			invites: [],
			skipUserIds: new Set(["enp-1"]),
			userIdByEmail: new Map([
				["clarence@yopmail.com", "user-clarence"],
				["witness@example.com", "user-witness"],
			]),
		})
		expect([...result.entries()]).toEqual([
			["user-clarence", "principal"],
			["user-witness", "witness"],
		])
	})

	it("does not enroll a guest invite that is not on the upload pre_signed list", () => {
		const result = resolvePresignedAutoViewerUserIds({
			uploadPreSignedParties: uploadPreSigned,
			toSignEmails: new Set(),
			invites: [{ email: "sean@yopmail.com", userId: "user-sean" }],
			skipUserIds: new Set(["enp-1"]),
			userIdByEmail: new Map([["clarence@yopmail.com", "user-clarence"]]),
		})
		expect(result.has("user-sean")).toBe(false)
		expect(result.get("user-clarence")).toBe("principal")
	})

	it("uses a matching invite only to resolve the upload pre_signed email to a userId", () => {
		const result = resolvePresignedAutoViewerUserIds({
			uploadPreSignedParties: [{ email: "clarence@yopmail.com", role: "principal" }],
			toSignEmails: new Set(),
			invites: [{ email: "clarence@yopmail.com", userId: "user-from-invite" }],
			skipUserIds: new Set(["enp-1"]),
		})
		expect([...result.entries()]).toEqual([["user-from-invite", "principal"]])
	})

	it("skips Unsigned to_sign emails and already-submitted live signers", () => {
		const result = resolvePresignedAutoViewerUserIds({
			uploadPreSignedParties: [
				{ email: "live@example.com", role: "principal" },
				{ email: "viewer@example.com", role: "principal" },
			],
			toSignEmails: new Set(["live@example.com"]),
			invites: [{ email: "viewer@example.com", userId: "user-viewer" }],
			skipUserIds: new Set(["enp-1", "user-live"]),
			userIdByEmail: new Map([
				["live@example.com", "user-live"],
				["viewer@example.com", "user-viewer"],
			]),
		})
		expect(result.has("user-live")).toBe(false)
		expect(result.get("user-viewer")).toBe("principal")
	})
})
