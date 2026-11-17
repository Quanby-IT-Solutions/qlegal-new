import type { DocumentSigningDetails } from "@repo/contracts"

import {
	buildParticipantsTimeline,
	calendarDateOnly,
	isAllowedVerifyLocation,
	resolveTimelineAppearanceMode,
	type TimelineReviewInput,
	type TimelineSourceData,
} from "./participants-timeline"

function details(
	overrides: Partial<DocumentSigningDetails> & {
		parties: DocumentSigningDetails["parties"]
	}
): DocumentSigningDetails {
	const { parties, ...rest } = overrides
	return {
		mode: "live",
		partyStructure: parties.length > 1 ? "multiple" : "individual",
		principalCapacity: "individual",
		notarizationMode: null,
		...rest,
		parties,
	}
}

function emptySources(overrides: Partial<TimelineSourceData> = {}): TimelineSourceData {
	return {
		joins: [],
		locationVerifies: [],
		presenceAnchors: [],
		meetingSigns: [],
		quicksignSigns: [],
		users: [
			{ id: "enp-1", email: "enp@example.com", name: "Atty. Reyes" },
			{ id: "client-1", email: "maya@example.com", name: "Maya Cruz" },
		],
		invites: [],
		...overrides,
	}
}

function review(overrides: Partial<TimelineReviewInput> = {}): TimelineReviewInput {
	return {
		id: "review-1",
		appointmentPurpose: "notarization",
		sessionMode: "remote",
		clientAppearanceMode: null,
		hybridParticipants: [],
		clientId: "client-1",
		clientName: "Maya Cruz",
		clientEmail: "maya@example.com",
		enpId: "enp-1",
		enpName: "Atty. Reyes",
		appointmentIds: ["apt-1"],
		files: [
			{
				fileObjectId: "file-1",
				displayName: "Affidavit.pdf",
				clientSigningDetails: details({
					parties: [
						{
							partyIndex: 0,
							name: "Maya Cruz",
							role: "client",
							email: "maya@example.com",
							signingStatus: "to_sign",
							signedAt: null,
							signedLocation: null,
						},
					],
				}),
			},
		],
		...overrides,
	}
}

describe("buildParticipantsTimeline", () => {
	it("returns no rows for consultations", () => {
		expect(
			buildParticipantsTimeline(review({ appointmentPurpose: "consultation" }), emptySources())
		).toEqual([])
	})

	it("uses the first LiveKit join across parent and split child appointments, not a later rejoin", () => {
		const entries = buildParticipantsTimeline(review({ appointmentIds: ["apt-1", "apt-child"] }), {
			...emptySources(),
			joins: [
				{
					appointmentId: "apt-child",
					userId: "client-1",
					joinedAt: new Date("2026-11-16T05:41:00.000Z"),
				},
				{
					appointmentId: "apt-1",
					userId: "client-1",
					joinedAt: new Date("2026-11-16T06:10:00.000Z"),
				},
				{
					appointmentId: "apt-1",
					userId: "enp-1",
					joinedAt: new Date("2026-11-16T05:30:00.000Z"),
				},
			],
			meetingSigns: [
				{
					appointmentId: "apt-1",
					documentFileObjectId: "file-1",
					signerUserId: "client-1",
					signerRole: "principal",
					status: "signed",
					signedAt: new Date("2026-11-16T05:52:00.000Z"),
				},
				{
					appointmentId: "apt-1",
					documentFileObjectId: "file-1",
					signerUserId: "enp-1",
					signerRole: "notary",
					status: "signed",
					signedAt: new Date("2026-11-16T05:58:00.000Z"),
				},
			],
		})

		expect(entries.map(entry => entry.role)).toEqual(["notary", "principal"])
		const enp = entries[0]!
		const principal = entries[1]!
		expect(enp.name).toBe("Atty. Reyes")
		expect(enp.mode).toBe("remote")
		expect(enp.joinedAt).toBe("2026-11-16T05:30:00.000Z")
		expect(enp.geolocationAt).toBeNull()
		expect(enp.signedAt).toBe("2026-11-16T05:58:00.000Z")
		expect(principal.joinedAt).toBe("2026-11-16T05:41:00.000Z")
		expect(principal.signedAt).toBe("2026-11-16T05:52:00.000Z")
	})

	it("uses the first allowed verify_location audit for IEN parties and skips VPN checks", () => {
		const entries = buildParticipantsTimeline(review({ sessionMode: "in_person" }), {
			...emptySources(),
			locationVerifies: [
				{
					appointmentId: "apt-1",
					userId: "client-1",
					occurredAt: new Date("2026-11-16T05:40:00.000Z"),
					allowed: false,
					stage: "verify_location",
				},
				{
					appointmentId: "apt-1",
					userId: "client-1",
					occurredAt: new Date("2026-11-16T05:41:00.000Z"),
					allowed: true,
					stage: "check_vpn",
				},
				{
					appointmentId: "apt-1",
					userId: "client-1",
					occurredAt: new Date("2026-11-16T05:45:00.000Z"),
					allowed: true,
					stage: "verify_location",
				},
				{
					appointmentId: "apt-1",
					userId: "client-1",
					occurredAt: new Date("2026-11-16T05:50:00.000Z"),
					allowed: true,
					stage: "verify_location",
				},
			],
			meetingSigns: [
				{
					appointmentId: "apt-1",
					documentFileObjectId: "file-1",
					signerUserId: "client-1",
					signerRole: "principal",
					status: "signed",
					signedAt: new Date("2026-11-16T05:55:00.000Z"),
				},
			],
		})

		const principal = entries.find(entry => entry.role === "principal")!
		expect(principal.mode).toBe("in_person")
		expect(principal.joinedAt).toBeNull()
		expect(principal.geolocationAt).toBe("2026-11-16T05:45:00.000Z")
		expect(principal.signedAt).toBe("2026-11-16T05:55:00.000Z")
	})

	it("for an IEN ENP prefers first verify_location and falls back to the presence anchor", () => {
		const withVerify = buildParticipantsTimeline(review({ sessionMode: "in_person" }), {
			...emptySources(),
			locationVerifies: [
				{
					appointmentId: "apt-1",
					userId: "enp-1",
					occurredAt: new Date("2026-11-16T05:20:00.000Z"),
					allowed: true,
					stage: "verify_location",
				},
			],
			presenceAnchors: [
				{
					appointmentId: "apt-1",
					enpUserId: "enp-1",
					capturedAt: new Date("2026-11-16T05:25:00.000Z"),
				},
			],
		})
		expect(withVerify[0]!.role).toBe("notary")
		expect(withVerify[0]!.mode).toBe("in_person")
		expect(withVerify[0]!.geolocationAt).toBe("2026-11-16T05:20:00.000Z")

		const withAnchorOnly = buildParticipantsTimeline(review({ sessionMode: "in_person" }), {
			...emptySources(),
			presenceAnchors: [
				{
					appointmentId: "apt-1",
					enpUserId: "enp-1",
					capturedAt: new Date("2026-11-16T05:25:00.000Z"),
				},
			],
		})
		expect(withAnchorOnly[0]!.geolocationAt).toBe("2026-11-16T05:25:00.000Z")
		expect(withAnchorOnly[0]!.joinedAt).toBeNull()
	})

	it("for a hybrid ENP records first join and notary signedAt, not geolocation", () => {
		const entries = buildParticipantsTimeline(review({ sessionMode: "hybrid" }), {
			...emptySources(),
			joins: [
				{
					appointmentId: "apt-1",
					userId: "enp-1",
					joinedAt: new Date("2026-11-16T05:30:00.000Z"),
				},
			],
			locationVerifies: [
				{
					appointmentId: "apt-1",
					userId: "enp-1",
					occurredAt: new Date("2026-11-16T05:20:00.000Z"),
					allowed: true,
					stage: "verify_location",
				},
			],
			meetingSigns: [
				{
					appointmentId: "apt-1",
					documentFileObjectId: "file-1",
					signerUserId: "enp-1",
					signerRole: "notary",
					status: "signed",
					signedAt: new Date("2026-11-16T05:58:00.000Z"),
				},
			],
		})
		const enp = entries[0]!
		expect(enp.mode).toBe("remote")
		expect(enp.joinedAt).toBe("2026-11-16T05:30:00.000Z")
		expect(enp.geolocationAt).toBeNull()
		expect(enp.signedAt).toBe("2026-11-16T05:58:00.000Z")
	})

	it("uses per-signer appearanceMode on hybrid, with fallbacks", () => {
		const hybridReview = review({
			sessionMode: "hybrid",
			clientAppearanceMode: "remote",
			hybridParticipants: [
				{ email: "witness@example.com", role: "witness", appearanceMode: "in_person" },
			],
			files: [
				{
					fileObjectId: "file-1",
					displayName: "Affidavit.pdf",
					clientSigningDetails: details({
						notarizationMode: "hybrid",
						partyStructure: "multiple",
						parties: [
							{
								partyIndex: 0,
								name: "Maya Cruz",
								role: "client",
								email: "maya@example.com",
								appearanceMode: "remote",
								signingStatus: "to_sign",
								signedAt: null,
								signedLocation: null,
							},
							{
								partyIndex: 1,
								name: "Tom Elis",
								role: "witness",
								email: "witness@example.com",
								appearanceMode: "in_person",
								signingStatus: "to_sign",
								signedAt: null,
								signedLocation: null,
							},
						],
					}),
				},
			],
		})
		const entries = buildParticipantsTimeline(hybridReview, emptySources())
		expect(entries.find(entry => entry.partyIndex === 0)?.mode).toBe("remote")
		expect(entries.find(entry => entry.partyIndex === 1)?.mode).toBe("in_person")
	})

	it("shows a pre-signed calendar date and never treats bootstrap MSR signedAt as a live sign", () => {
		const entries = buildParticipantsTimeline(
			review({
				files: [
					{
						fileObjectId: "file-1",
						displayName: "Affidavit.pdf",
						clientSigningDetails: details({
							mode: "pre_signed",
							parties: [
								{
									partyIndex: 0,
									name: "Maya Cruz",
									role: "client",
									email: "maya@example.com",
									signingStatus: "pre_signed",
									signedAt: "2026-11-05",
									signedLocation: "Quezon City",
								},
							],
						}),
					},
				],
			}),
			{
				...emptySources(),
				joins: [
					{
						appointmentId: "apt-1",
						userId: "client-1",
						joinedAt: new Date("2026-11-16T05:41:00.000Z"),
					},
				],
				meetingSigns: [
					{
						appointmentId: "apt-1",
						documentFileObjectId: "file-1",
						signerUserId: "client-1",
						signerRole: "principal",
						status: "signed",
						signedAt: new Date("2026-11-16T05:00:00.000Z"),
					},
				],
			}
		)
		const principal = entries.find(entry => entry.role === "principal")!
		expect(principal.joinedAt).toBe("2026-11-16T05:41:00.000Z")
		expect(principal.signedAt).toBeNull()
		expect(principal.preSignedOn).toBe("2026-11-05")
		expect(principal.documents[0]?.signedAt).toBeNull()
		expect(principal.documents[0]?.preSignedOn).toBe("2026-11-05")
	})

	it("keeps per-document live signedAt and lifts the earliest to the entry", () => {
		const entries = buildParticipantsTimeline(
			review({
				files: [
					{
						fileObjectId: "file-a",
						displayName: "Deed.pdf",
						clientSigningDetails: details({
							parties: [
								{
									partyIndex: 0,
									name: "Maya Cruz",
									role: "client",
									email: "maya@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
							],
						}),
					},
					{
						fileObjectId: "file-b",
						displayName: "Affidavit.pdf",
						clientSigningDetails: details({
							parties: [
								{
									partyIndex: 0,
									name: "Maya Cruz",
									role: "client",
									email: "maya@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
							],
						}),
					},
				],
			}),
			{
				...emptySources(),
				meetingSigns: [
					{
						appointmentId: "apt-1",
						documentFileObjectId: "file-a",
						signerUserId: "client-1",
						signerRole: "principal",
						status: "signed",
						signedAt: new Date("2026-11-16T05:52:00.000Z"),
					},
					{
						appointmentId: "apt-1",
						documentFileObjectId: "file-b",
						signerUserId: "client-1",
						signerRole: "principal",
						status: "signed",
						signedAt: new Date("2026-11-16T05:58:00.000Z"),
					},
				],
			}
		)
		const principal = entries.find(entry => entry.role === "principal")!
		expect(principal.signedAt).toBe("2026-11-16T05:52:00.000Z")
		expect(principal.documents.map(doc => [doc.displayName, doc.signedAt])).toEqual([
			["Deed.pdf", "2026-11-16T05:52:00.000Z"],
			["Affidavit.pdf", "2026-11-16T05:58:00.000Z"],
		])
	})

	it("maps an invited signer by email to their join time once they have an account", () => {
		const entries = buildParticipantsTimeline(
			review({
				files: [
					{
						fileObjectId: "file-1",
						displayName: "Affidavit.pdf",
						clientSigningDetails: details({
							partyStructure: "multiple",
							parties: [
								{
									partyIndex: 0,
									name: "Maya Cruz",
									role: "client",
									email: "maya@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
								{
									partyIndex: 1,
									name: "Tom Elis",
									role: "witness",
									email: "tom@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
							],
						}),
					},
				],
			}),
			{
				...emptySources({
					users: [
						{ id: "enp-1", email: "enp@example.com", name: "Atty. Reyes" },
						{ id: "client-1", email: "maya@example.com", name: "Maya Cruz" },
						{ id: "guest-1", email: "tom@example.com", name: "Tom Elis" },
					],
				}),
				joins: [
					{
						appointmentId: "apt-1",
						userId: "guest-1",
						joinedAt: new Date("2026-11-16T05:44:00.000Z"),
					},
				],
				invites: [
					{
						appointmentId: "apt-1",
						email: "tom@example.com",
						userId: "guest-1",
						intendedRole: "witness",
						appearanceMode: "remote",
					},
				],
			}
		)
		const witness = entries.find(entry => entry.role === "witness")!
		expect(witness.userId).toBe("guest-1")
		expect(witness.joinedAt).toBe("2026-11-16T05:44:00.000Z")
	})

	it("leaves join, geo, and sign null when an invitee has no account", () => {
		const entries = buildParticipantsTimeline(
			review({
				files: [
					{
						fileObjectId: "file-1",
						displayName: "Affidavit.pdf",
						clientSigningDetails: details({
							partyStructure: "multiple",
							parties: [
								{
									partyIndex: 0,
									name: "Maya Cruz",
									role: "client",
									email: "maya@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
								{
									partyIndex: 1,
									name: "Tom Elis",
									role: "witness",
									email: "tom@example.com",
									signingStatus: "to_sign",
									signedAt: null,
									signedLocation: null,
								},
							],
						}),
					},
				],
			}),
			emptySources({
				invites: [
					{
						appointmentId: "apt-1",
						email: "tom@example.com",
						userId: null,
						intendedRole: "witness",
						appearanceMode: "remote",
					},
				],
			})
		)
		const witness = entries.find(entry => entry.role === "witness")!
		expect(witness.userId).toBeNull()
		expect(witness.joinedAt).toBeNull()
		expect(witness.geolocationAt).toBeNull()
		expect(witness.signedAt).toBeNull()
	})

	it("still emits parties with null timestamps when events were not recorded", () => {
		const entries = buildParticipantsTimeline(review(), emptySources())
		expect(entries).toHaveLength(2)
		expect(entries[0]!.joinedAt).toBeNull()
		expect(entries[0]!.signedAt).toBeNull()
		expect(entries[1]!.joinedAt).toBeNull()
		expect(entries[1]!.signedAt).toBeNull()
	})
})

describe("timeline helpers", () => {
	it("keeps YYYY-MM-DD pre-signed dates without a timezone shift", () => {
		expect(calendarDateOnly("2026-11-05")).toBe("2026-11-05")
		expect(calendarDateOnly("2026-11-05T16:00:00.000Z")).toBe("2026-11-05")
		expect(calendarDateOnly(null)).toBeNull()
	})

	it("accepts only allowed verify_location audits", () => {
		expect(
			isAllowedVerifyLocation({
				appointmentId: "apt-1",
				userId: "u1",
				occurredAt: new Date(),
				allowed: true,
				stage: "verify_location",
			})
		).toBe(true)
		expect(
			isAllowedVerifyLocation({
				appointmentId: "apt-1",
				userId: "u1",
				occurredAt: new Date(),
				allowed: true,
				stage: "check_vpn",
			})
		).toBe(false)
	})

	it("resolves hybrid appearance from party, then document, then session, then client preference", () => {
		expect(
			resolveTimelineAppearanceMode({
				role: "principal",
				sessionMode: "hybrid",
				partyAppearance: "in_person",
				documentModes: ["hybrid"],
				clientAppearanceMode: "remote",
				partyIndex: 0,
				email: "maya@example.com",
				hybridParticipants: [],
			})
		).toBe("in_person")
		expect(
			resolveTimelineAppearanceMode({
				role: "principal",
				sessionMode: "hybrid",
				partyAppearance: null,
				documentModes: ["remote"],
				clientAppearanceMode: "in_person",
				partyIndex: 0,
				email: "maya@example.com",
				hybridParticipants: [],
			})
		).toBe("remote")
		expect(
			resolveTimelineAppearanceMode({
				role: "principal",
				sessionMode: "hybrid",
				partyAppearance: null,
				documentModes: ["hybrid"],
				clientAppearanceMode: "remote",
				partyIndex: 0,
				email: "maya@example.com",
				hybridParticipants: [],
			})
		).toBe("remote")
		expect(
			resolveTimelineAppearanceMode({
				role: "notary",
				sessionMode: "hybrid",
				documentModes: ["hybrid"],
				clientAppearanceMode: null,
				partyIndex: null,
				email: null,
				hybridParticipants: [],
			})
		).toBe("remote")
	})
})
