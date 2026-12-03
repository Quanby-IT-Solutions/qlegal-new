import {
	isViewerAssignment,
	presignedAnnotationsFromSigningDetails,
	preSignedAssignmentAlreadySigned,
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

describe("preSignedAssignmentAlreadySigned", () => {
	const base = {
		isPreSigned: true,
		role: "witness",
		userId: "witness-1",
		enpUserId: "enp-1",
		isToSign: false,
		participationRole: "signer" as const,
	}

	it("treats an explicit auto-viewer as already signed even when qsign party ids are set", () => {
		expect(
			preSignedAssignmentAlreadySigned({
				...base,
				participationRole: "viewer",
				qsignPartyIds: new Set(["other-1"]),
			})
		).toBe(true)
	})

	it("uses the uploaded qsign party ids instead of the viewer rule", () => {
		expect(
			preSignedAssignmentAlreadySigned({
				...base,
				qsignPartyIds: new Set(["witness-1"]),
			})
		).toBe(true)
		expect(
			preSignedAssignmentAlreadySigned({
				...base,
				userId: "added-later",
				qsignPartyIds: new Set(["witness-1"]),
			})
		).toBe(false)
		expect(
			isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: true,
				isToSign: false,
				participationRole: "signer",
			})
		).toBe(true)
	})

	it("falls back to the viewer rule when there is no qsign party set", () => {
		expect(preSignedAssignmentAlreadySigned({ ...base, qsignPartyIds: null })).toBe(true)
		expect(
			preSignedAssignmentAlreadySigned({
				...base,
				qsignPartyIds: null,
				isToSign: true,
			})
		).toBe(false)
	})
})
