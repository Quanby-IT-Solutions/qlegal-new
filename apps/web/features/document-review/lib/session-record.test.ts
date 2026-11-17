import type { ParticipantsTimelineEntry } from "@repo/contracts"
import { describe, expect, it } from "vitest"

import {
	formatSessionRecordDateTime,
	formatSessionRecordPreSignedOn,
	sessionRecordView,
	shouldShowSessionRecord,
	timelineModeLabel,
	timelineRoleLabel,
} from "./session-record"

function entry(
	overrides: Partial<ParticipantsTimelineEntry> = {}
): ParticipantsTimelineEntry {
	return {
		userId: "client-1",
		email: "maya@example.com",
		partyIndex: 0,
		name: "Maya Cruz",
		role: "principal",
		mode: "remote",
		joinedAt: "2026-11-16T05:41:00.000Z",
		geolocationAt: null,
		signedAt: "2026-11-16T05:52:00.000Z",
		preSignedOn: null,
		documents: [
			{
				fileObjectId: "file-1",
				displayName: "Affidavit.pdf",
				signedAt: "2026-11-16T05:52:00.000Z",
				preSignedOn: null,
			},
		],
		...overrides,
	}
}

describe("session record formatting", () => {
	it("formats timestamps in Asia/Manila without shifting a pre-signed calendar date", () => {
		expect(formatSessionRecordDateTime("2026-11-16T05:41:00.000Z")).toBe(
			"Nov 16, 2026, 1:41 PM"
		)
		expect(formatSessionRecordPreSignedOn("2026-11-05")).toBe("Pre-signed Nov 5, 2026")
		expect(formatSessionRecordPreSignedOn("2026-11-05T16:00:00.000Z")).toBe(
			"Pre-signed Nov 5, 2026"
		)
	})

	it("compacts a REN row and uses not recorded when a time is missing", () => {
		expect(sessionRecordView(entry()).lines).toEqual([
			"Joined Nov 16, 2026, 1:41 PM \u00B7 Signed 1:52 PM",
		])
		expect(sessionRecordView(entry({ joinedAt: null, signedAt: null, documents: [] })).lines).toEqual([
			"Joined — not recorded \u00B7 Signed — not recorded",
		])
	})

	it("compacts an IEN row as Location verified plus Signed", () => {
		expect(
			sessionRecordView(
				entry({
					mode: "in_person",
					joinedAt: null,
					geolocationAt: "2026-11-16T05:45:00.000Z",
					signedAt: "2026-11-16T05:55:00.000Z",
					documents: [
						{
							fileObjectId: "file-1",
							displayName: "Affidavit.pdf",
							signedAt: "2026-11-16T05:55:00.000Z",
							preSignedOn: null,
						},
					],
				})
			).lines
		).toEqual(["Location verified Nov 16, 2026, 1:45 PM \u00B7 Signed 1:55 PM"])
	})

	it("shows a pre-signed date alongside join or geo, never a bootstrap sign time", () => {
		expect(
			sessionRecordView(
				entry({
					signedAt: null,
					preSignedOn: "2026-11-05",
					documents: [
						{
							fileObjectId: "file-1",
							displayName: "Affidavit.pdf",
							signedAt: null,
							preSignedOn: "2026-11-05",
						},
					],
				})
			).lines
		).toEqual(["Joined Nov 16, 2026, 1:41 PM \u00B7 Pre-signed Nov 5, 2026"])
	})

	it("lists per-file signed lines when live signatures fall in different minutes", () => {
		const view = sessionRecordView(
			entry({
				signedAt: "2026-11-16T05:52:00.000Z",
				documents: [
					{
						fileObjectId: "file-a",
						displayName: "Deed.pdf",
						signedAt: "2026-11-16T05:52:00.000Z",
						preSignedOn: null,
					},
					{
						fileObjectId: "file-b",
						displayName: "Affidavit.pdf",
						signedAt: "2026-11-16T05:58:00.000Z",
						preSignedOn: null,
					},
				],
			})
		)
		expect(view.lines).toEqual([
			"Joined Nov 16, 2026, 1:41 PM",
			"Signed Deed.pdf 1:52 PM",
			"Signed Affidavit.pdf 1:58 PM",
		])
	})

	it("labels the ENP and hides the record on consultations or incomplete requests", () => {
		expect(timelineRoleLabel({ role: "notary", partyIndex: null })).toBe("ENP")
		expect(timelineModeLabel("in_person")).toBe("IEN")
		expect(
			shouldShowSessionRecord({
				notarizationComplete: true,
				appointmentPurpose: "consultation",
				entries: [entry()],
			})
		).toBe(false)
		expect(
			shouldShowSessionRecord({
				notarizationComplete: false,
				entries: [entry()],
			})
		).toBe(false)
		expect(
			shouldShowSessionRecord({
				notarizationComplete: true,
				appointmentPurpose: "notarization",
				entries: [entry()],
			})
		).toBe(true)
	})
})
