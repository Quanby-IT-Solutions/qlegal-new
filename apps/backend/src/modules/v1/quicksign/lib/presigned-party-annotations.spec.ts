import {
	isViewerAssignment,
	presignedAnnotationsFromSigningDetails,
} from "./presigned-party-annotations"

const details = {
	mode: "pre_signed",
	parties: [
		{
			partyIndex: 0,
			email: "client@example.com",
			signingStatus: "pre_signed",
			signedAt: "2026-11-01",
			signedLocation: "Manila",
		},
		{
			partyIndex: 1,
			email: "witness@example.com",
			signingStatus: "pre_signed",
			signedAt: "2026-10-31",
			signedLocation: "Cebu",
		},
		{
			partyIndex: 2,
			email: "live@example.com",
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		},
	],
}

describe("presignedAnnotationsFromSigningDetails", () => {
	it("maps pre-signed and unsigned parties by email, including the booking client", () => {
		const emailByUserId = new Map([
			["client-1", "client@example.com"],
			["wit-1", "witness@example.com"],
			["live-1", "live@example.com"],
		])
		const map = presignedAnnotationsFromSigningDetails(details, {
			clientUserId: "client-1",
			emailByUserId,
		})
		expect(map.get("client-1")).toEqual({
			signingStatus: "pre_signed",
			signedAt: "2026-11-01",
			signedLocation: "Manila",
		})
		expect(map.get("wit-1")).toEqual({
			signingStatus: "pre_signed",
			signedAt: "2026-10-31",
			signedLocation: "Cebu",
		})
		expect(map.get("live-1")).toEqual({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
	})
})

describe("isViewerAssignment", () => {
	it("adds a pre-signed person as a viewer and keeps unsigned people as signers", () => {
		expect(
			isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: true,
				isToSign: false,
				participationRole: "viewer",
			})
		).toBe(true)
		expect(
			isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: true,
				isToSign: true,
				participationRole: "signer",
			})
		).toBe(false)
	})

	it("still treats an upload-tagged pre-signed person as a viewer if the client omits participationRole", () => {
		expect(
			isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: true,
				isToSign: false,
			})
		).toBe(true)
	})

	it("never makes the ENP a viewer", () => {
		expect(
			isViewerAssignment({
				isEnp: true,
				isPreSignedDocument: true,
				isToSign: false,
				participationRole: "viewer",
			})
		).toBe(false)
	})
})
