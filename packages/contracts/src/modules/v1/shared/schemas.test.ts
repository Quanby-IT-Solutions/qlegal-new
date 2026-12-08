import { describe, expect, it } from "vitest"

import {
	areSignerSchedulesShared,
	BOUNDED_JSON_RECORD_MAX_KEYS,
	BOUNDED_JSON_STRING_MAX_LENGTH,
	BoundedJsonRecordSchema,
	compareCalendarYmd,
	documentSigningInputFromUnknown,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	expectedSessionSignerCountForDocumentSigning,
	ExpectedSessionSignerCountSchema,
	HexColorSchema,
	hybridSessionSignerMinimumMessage,
	isCalendarYmd,
	isRequesterOnlyParty,
	migrateSessionSignerRolesToSigningMode,
	nonEnpSessionSignerSlots,
	normalizePhilippineMobile,
	OptionalPhoneSchema,
	orderQueuedSignersBySchedule,
	PhilippinePhoneSchema,
	preferredQuotedSessionSignerRoles,
	queuedSigningOrderIndexes,
	quotedSessionSignerCountForDocumentSigning,
	quotedSessionSignerRolesFromDocumentSigning,
	RequiredSessionSignerSlotsSchema,
	resolveSplitBookingClientChildId,
	sessionSignerDisplayNames,
	sessionSignerRolesFromDocumentSigning,
	shouldSplitRenIntoChildMeetings,
	syncEnpScheduledAtFromNonEnpSigners,
	validatePreSignedSessionSignerRoles,
	validateSessionSignerRolesForSigningMode,
	validateSessionSignerSlots,
} from "./schemas.js"

describe("session signer slots", () => {
	const shared = new Date(Date.now() + 24 * 60 * 60_000).toISOString()
	const later = new Date(Date.now() + 48 * 60 * 60_000).toISOString()

	it("derives principal and witness seats from client parties", () => {
		expect(
			expectedSessionSignerCountForDocumentSigning({
				mode: "live",
				parties: [{}, {}],
			})
		).toBe(3)
		expect(
			expectedSessionSignerCountForDocumentSigning({
				mode: "pre_signed",
				parties: [{}, {}],
			})
		).toBe(2)
	})

	it("keeps explicit pure pre-signed seats (ENP + later witnesses only)", () => {
		const parties = [
			{ partyIndex: 0, role: "client", signingStatus: "pre_signed" },
			{ partyIndex: 1, role: "witness", signingStatus: "pre_signed" },
		]
		expect(sessionSignerRolesFromDocumentSigning({ mode: "pre_signed", parties })).toEqual([
			"enp",
			"witness",
		])
		expect(expectedSessionSignerCountForDocumentSigning({ mode: "pre_signed", parties })).toBe(2)
	})

	it("counts ENP plus every to_sign party on a mixed pre-signed file and excludes pre_signed parties", () => {
		const parties = [
			{
				partyIndex: 0,
				email: "maria@example.com",
				role: "client",
				signingStatus: "to_sign",
			},
			{
				partyIndex: 1,
				email: "ben@example.com",
				role: "client",
				signingStatus: "to_sign",
			},
			{
				partyIndex: 2,
				email: "ana@example.com",
				role: "client",
				signingStatus: "pre_signed",
			},
			{
				partyIndex: 3,
				email: "liza@example.com",
				role: "witness",
				signingStatus: "pre_signed",
			},
		]
		expect(sessionSignerRolesFromDocumentSigning({ mode: "pre_signed", parties })).toEqual([
			"enp",
			"principal",
			"principal",
		])
		expect(expectedSessionSignerCountForDocumentSigning({ mode: "pre_signed", parties })).toBe(3)
		// Pricing / stored quotes keep the historical under-count.
		expect(quotedSessionSignerRolesFromDocumentSigning({ mode: "pre_signed", parties })).toEqual([
			"enp",
			"witness",
		])
		expect(quotedSessionSignerCountForDocumentSigning({ mode: "pre_signed", parties })).toBe(2)
	})

	it("does not seat a requester-only uploader as a principal in a live quote", () => {
		const added = { partyIndex: 1, email: "ben@example.com", role: "client", signingStatus: "to_sign" }
		const withUploader = quotedSessionSignerRolesFromDocumentSigning({
			mode: "live",
			parties: [{ partyIndex: 0 }, added],
		})
		const requesterOnly = quotedSessionSignerRolesFromDocumentSigning({
			mode: "live",
			parties: [{ partyIndex: 0, requesterOnly: true }, added],
		})
		expect(withUploader).toEqual(["enp", "principal", "principal"])
		expect(requesterOnly).toEqual(["enp", "principal"])
		expect(isRequesterOnlyParty({ partyIndex: 0, requesterOnly: true })).toBe(true)
		expect(isRequesterOnlyParty({ partyIndex: 0 })).toBe(false)
		expect(isRequesterOnlyParty(null)).toBe(false)
	})

	it("names the principal from the signing client when the uploader is requester-only", () => {
		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }],
				signingMode: "live",
				enpName: "Atty. Rivera",
				clientName: "Booking Client",
				parties: [
					{ name: "Uploader Only", requesterOnly: true },
					{ name: "Sean Palacay", role: "client" },
				],
			})
		).toEqual(["Atty. Rivera", "Sean Palacay"])

		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }],
				signingMode: "pre_signed",
				enpName: "Atty. Rivera",
				clientName: "Booking Client",
				parties: [
					{ name: "Uploader Only", requesterOnly: true },
					{ name: "Sean Palacay", role: "client" },
				],
			})
		).toEqual(["Atty. Rivera", "Sean Palacay"])
	})

	it("maps a later to_sign witness as witness and ignores a stale all-unsigned pre_signed flip", () => {
		const mixedWitness = [
			{ partyIndex: 0, role: "client", signingStatus: "pre_signed" },
			{ partyIndex: 1, role: "witness", signingStatus: "to_sign" },
		]
		expect(
			sessionSignerRolesFromDocumentSigning({ mode: "pre_signed", parties: mixedWitness })
		).toEqual(["enp", "witness"])
		expect(
			expectedSessionSignerCountForDocumentSigning({ mode: "pre_signed", parties: mixedWitness })
		).toBe(2)

		const staleAllUnsigned = [
			{ partyIndex: 0, role: "client", signingStatus: "to_sign" },
			{ partyIndex: 1, role: "witness", signingStatus: "to_sign" },
		]
		expect(
			sessionSignerRolesFromDocumentSigning({ mode: "pre_signed", parties: staleAllUnsigned })
		).toEqual(["enp", "witness"])
		expect(
			expectedSessionSignerCountForDocumentSigning({
				mode: "pre_signed",
				parties: staleAllUnsigned,
			})
		).toBe(2)
	})

	it("parses stored signing details for assignment-time cap recomputation", () => {
		expect(documentSigningInputFromUnknown(null)).toBeNull()
		expect(
			documentSigningInputFromUnknown({
				mode: "pre_signed",
				parties: [{ signingStatus: "to_sign" }],
			})
		).toEqual({
			mode: "pre_signed",
			parties: [{ signingStatus: "to_sign" }],
		})
	})

	it("maps ENP and party names onto quote signer slots", () => {
		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }, { role: "witness" }],
				signingMode: "live",
				enpName: "Atty. Rivera",
				clientName: "Booking Client",
				parties: [{ name: "Maria Cruz" }, { name: "Ana Reyes" }],
			})
		).toEqual(["Atty. Rivera", "Maria Cruz", "Ana Reyes"])

		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }],
				signingMode: "live",
				enpName: "Atty. Rivera",
				clientName: "Maria Cruz",
			})
		).toEqual(["Atty. Rivera", "Maria Cruz"])

		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "witness" }],
				signingMode: "pre_signed",
				enpName: "Atty. Rivera",
				parties: [{ name: "Maria Cruz" }, { name: "Ana Reyes" }],
			})
		).toEqual(["Atty. Rivera", "Ana Reyes"])
	})

	it("names the principal from the parties list, not the ENP user or a legacy enp role", () => {
		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }],
				signingMode: "pre_signed",
				enpName: "New Testing",
				clientName: "New Testing",
				parties: [{ name: "clients Testing", role: "enp" }],
			})
		).toEqual(["New Testing", "clients Testing"])

		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }, { role: "witness" }],
				signingMode: "pre_signed",
				enpName: "New Testing",
				clientName: "New Testing",
				parties: [
					{ name: "clients Testing", role: "enp" },
					{ name: "Ana Reyes", role: "witness" },
				],
			})
		).toEqual(["New Testing", "clients Testing", "Ana Reyes"])
	})

	it("maps added client and witness roles onto session seats", () => {
		const parties = [
			{ name: "Maria Cruz" },
			{ name: "Ana Reyes", role: "client" },
			{ name: "Ben Cruz", role: "witness" },
			{ name: "Atty. Lee", role: "enp" },
		]
		expect(sessionSignerRolesFromDocumentSigning({ mode: "live", parties })).toEqual([
			"enp",
			"principal",
			"principal",
			"witness",
			"witness",
		])
		expect(expectedSessionSignerCountForDocumentSigning({ mode: "live", parties })).toBe(5)
		expect(
			sessionSignerDisplayNames({
				slots: [{ role: "enp" }, { role: "principal" }, { role: "principal" }, { role: "witness" }],
				signingMode: "live",
				enpName: "Atty. Rivera",
				clientName: "Booking Client",
				parties,
			})
		).toEqual(["Atty. Rivera", "Maria Cruz", "Ana Reyes", "Ben Cruz"])

		expect(
			orderQueuedSignersBySchedule(
				[
					{ userId: "client-party", role: "client" },
					{ userId: "named-enp", role: "enp" },
					{ userId: "witness", role: "witness" },
				],
				[
					{ role: "enp", scheduledAt: shared },
					{ role: "principal", scheduledAt: later },
					{ role: "witness", scheduledAt: shared },
				],
				"quoting-enp"
			).map(signer => signer.userId)
		).toEqual(["witness", "client-party"])
	})

	it("treats same-minute schedules as shared", () => {
		expect(
			areSignerSchedulesShared([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: shared.replace(/\.\d{3}Z$/, ".030Z") },
			])
		).toBe(true)
	})

	it("detects split schedules across different minutes", () => {
		expect(
			areSignerSchedulesShared([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: later },
			])
		).toBe(false)
	})

	it("shouldSplitRenIntoChildMeetings when non-ENP times differ", () => {
		expect(
			shouldSplitRenIntoChildMeetings([
				{ role: "enp", scheduledAt: later },
				{ role: "principal", scheduledAt: shared },
				{ role: "witness", scheduledAt: later },
			])
		).toBe(true)
		expect(
			shouldSplitRenIntoChildMeetings([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: shared },
				{ role: "witness", scheduledAt: shared },
			])
		).toBe(false)
	})

	it("lists non-ENP slots for REN child meetings", () => {
		expect(
			nonEnpSessionSignerSlots([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: later },
				{ role: "witness", scheduledAt: shared },
			])
		).toEqual([
			{ role: "principal", scheduledAt: later },
			{ role: "witness", scheduledAt: shared },
		])
	})

	it("syncs ENP schedule to the latest non-ENP signer time", () => {
		expect(
			syncEnpScheduledAtFromNonEnpSigners([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: later },
				{ role: "witness", scheduledAt: shared },
			])
		).toEqual([
			{ role: "enp", scheduledAt: later },
			{ role: "principal", scheduledAt: later },
			{ role: "witness", scheduledAt: shared },
		])
	})

	it("orders queued signing by schedule and keeps the ENP last on a tie", () => {
		const early = new Date(Date.now() + 2 * 60 * 60_000).toISOString()
		const mid = new Date(Date.now() + 3 * 60 * 60_000).toISOString()
		const slots = [
			{ role: "enp" as const, scheduledAt: later },
			{ role: "principal" as const, scheduledAt: later },
			{ role: "witness" as const, scheduledAt: early },
			{ role: "principal" as const, scheduledAt: mid },
		]
		expect(queuedSigningOrderIndexes(slots)).toEqual([2, 3, 1, 0])
		expect(
			orderQueuedSignersBySchedule(
				[
					{ userId: "principal-late", role: "principal" },
					{ userId: "witness", role: "witness" },
					{ userId: "principal-mid", role: "principal" },
				],
				slots,
				"enp"
			).map(signer => signer.userId)
		).toEqual(["witness", "principal-mid", "principal-late"])
	})

	it("keeps the earlier seat when two queued times match, and still places the ENP last", () => {
		const slots = [
			{ role: "enp" as const, scheduledAt: later },
			{ role: "principal" as const, scheduledAt: later },
			{ role: "witness" as const, scheduledAt: later },
		]
		expect(queuedSigningOrderIndexes(slots)).toEqual([1, 2, 0])
		expect(
			orderQueuedSignersBySchedule(
				[
					{ userId: "principal", role: "principal" },
					{ userId: "witness", role: "witness" },
					{ userId: "enp", role: "notary" },
				],
				slots,
				"enp"
			).map(signer => signer.userId)
		).toEqual(["principal", "witness"])
	})

	it("leaves ENP-only slots unchanged when syncing", () => {
		expect(syncEnpScheduledAtFromNonEnpSigners([{ role: "enp", scheduledAt: shared }])).toEqual([
			{ role: "enp", scheduledAt: shared },
		])
	})

	it("requires datetime on each slot for quotes", () => {
		expect(
			RequiredSessionSignerSlotsSchema.safeParse([
				{ role: "enp", scheduledAt: shared },
				{ role: "principal", scheduledAt: shared },
			]).success
		).toBe(true)
		expect(validateSessionSignerSlots([{ role: "enp", scheduledAt: "" }], "pre_signed")).toMatch(
			/needs a schedule/
		)
	})

	it("rejects schedules in the past with guidance to pick a future slot", () => {
		expect(
			validateSessionSignerSlots(
				[{ role: "enp", scheduledAt: "2020-01-01T00:00:00.000Z" }],
				"pre_signed"
			)
		).toMatch(/already passed[\s\S]*original appointment time has passed/i)

		expect(
			validateSessionSignerSlots(
				[
					{ role: "enp", scheduledAt: "2020-01-01T00:00:00.000Z" },
					{ role: "principal", scheduledAt: "2020-01-01T00:00:00.000Z" },
				],
				"live",
				{ sharedSchedule: true }
			)
		).toMatch(/This schedule is in the past[\s\S]*original appointment time has passed/i)
	})
})

describe("pre-signed session signer roles", () => {
	it("allows ENP-only roles for pre-signed documents", () => {
		expect(validatePreSignedSessionSignerRoles(["enp"])).toBeNull()
		expect(validateSessionSignerRolesForSigningMode(["enp"], "pre_signed")).toBeNull()
	})

	it("rejects principals on pre-signed documents", () => {
		expect(validatePreSignedSessionSignerRoles(["enp", "principal"])).toBe(
			"Pre-signed documents do not include the client as a session signer."
		)
	})

	it("migrates live roles to ENP + witnesses when switching to pre-signed", () => {
		expect(
			migrateSessionSignerRolesToSigningMode(["enp", "principal", "witness"], "pre_signed")
		).toEqual(["enp", "witness"])
	})

	it("migrates pre-signed roles back to include the principal for live signing", () => {
		expect(migrateSessionSignerRolesToSigningMode(["enp", "witness"], "live")).toEqual([
			"enp",
			"principal",
			"witness",
		])
	})
})

describe("isCalendarYmd", () => {
	it("accepts real calendar dates", () => {
		expect(isCalendarYmd("2026-07-22")).toBe(true)
		expect(isCalendarYmd("2024-02-29")).toBe(true)
		expect(isCalendarYmd("2000-01-01")).toBe(true)
	})

	it("rejects non YYYY-MM-DD shapes", () => {
		expect(isCalendarYmd("")).toBe(false)
		expect(isCalendarYmd("2026/07/22")).toBe(false)
		expect(isCalendarYmd("26-07-22")).toBe(false)
		expect(isCalendarYmd("2026-7-22")).toBe(false)
		expect(isCalendarYmd("not-a-date")).toBe(false)
	})

	it("rejects impossible calendar dates", () => {
		expect(isCalendarYmd("2025-02-29")).toBe(false)
		expect(isCalendarYmd("2026-13-01")).toBe(false)
		expect(isCalendarYmd("2026-00-10")).toBe(false)
		expect(isCalendarYmd("2026-04-31")).toBe(false)
	})
})

describe("compareCalendarYmd", () => {
	it("orders dates lexicographically", () => {
		expect(compareCalendarYmd("2026-01-01", "2026-01-02")).toBeLessThan(0)
		expect(compareCalendarYmd("2026-12-31", "2026-01-01")).toBeGreaterThan(0)
		expect(compareCalendarYmd("2026-07-22", "2026-07-22")).toBe(0)
	})
})

describe("normalizePhilippineMobile", () => {
	it("normalizes local and E.164 PH mobiles", () => {
		expect(normalizePhilippineMobile("09171234567")).toBe("+639171234567")
		expect(normalizePhilippineMobile("+63 917 123 4567")).toBe("+639171234567")
		expect(normalizePhilippineMobile("639171234567")).toBe("+639171234567")
		expect(normalizePhilippineMobile("9171234567")).toBe("+639171234567")
	})

	it("rejects non-PH and invalid values", () => {
		expect(normalizePhilippineMobile("")).toBeNull()
		expect(normalizePhilippineMobile("+14155552671")).toBeNull()
		expect(normalizePhilippineMobile("08171234567")).toBeNull()
		expect(normalizePhilippineMobile("091712345")).toBeNull()
	})
})

describe("PhilippinePhoneSchema", () => {
	it("requires a valid Philippine mobile number", () => {
		expect(PhilippinePhoneSchema.safeParse("09171234567").success).toBe(true)
		expect(PhilippinePhoneSchema.safeParse("").success).toBe(false)
		expect(PhilippinePhoneSchema.safeParse("+14155552671").success).toBe(false)
	})
})

describe("OptionalPhoneSchema", () => {
	it("accepts empty and Philippine mobile numbers", () => {
		expect(OptionalPhoneSchema.safeParse("").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("+63 917 123 4567").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("09171234567").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("+639171234567").success).toBe(true)
	})

	it("rejects letters, too-short, and non-PH numbers", () => {
		expect(OptionalPhoneSchema.safeParse("call-me-now").success).toBe(false)
		expect(OptionalPhoneSchema.safeParse("0917ABC4567").success).toBe(false)
		expect(OptionalPhoneSchema.safeParse("12345").success).toBe(false)
		expect(OptionalPhoneSchema.safeParse("+14155552671").success).toBe(false)
	})
})

describe("BoundedJsonRecordSchema", () => {
	it("accepts sampled form-style JSON values", () => {
		const result = BoundedJsonRecordSchema.parse({
			client_name: "Ada",
			page_count: 2,
			agreed: true,
			notes: null,
			witnesses: ["Ben", "Cara"],
			address: {
				city: "Makati",
				province: "Metro Manila",
			},
		})

		expect(result).toEqual({
			client_name: "Ada",
			page_count: 2,
			agreed: true,
			notes: null,
			witnesses: ["Ben", "Cara"],
			address: {
				city: "Makati",
				province: "Metro Manila",
			},
		})
	})

	it("rejects records over the key-count cap", () => {
		const tooManyKeys = Object.fromEntries(
			Array.from({ length: BOUNDED_JSON_RECORD_MAX_KEYS + 1 }, (_, index) => [
				`field_${index}`,
				"value",
			])
		)

		expect(BoundedJsonRecordSchema.safeParse(tooManyKeys).success).toBe(false)
	})

	it("rejects unsupported values and oversize strings", () => {
		expect(BoundedJsonRecordSchema.safeParse({ signedAt: new Date() }).success).toBe(false)
		expect(
			BoundedJsonRecordSchema.safeParse({
				notes: "x".repeat(BOUNDED_JSON_STRING_MAX_LENGTH + 1),
			}).success
		).toBe(false)
	})
})

describe("HexColorSchema", () => {
	it("accepts #RRGGBB", () => {
		expect(HexColorSchema.safeParse("#8B30EC").success).toBe(true)
		expect(HexColorSchema.safeParse("#000000").success).toBe(true)
	})

	it("rejects invalid colors", () => {
		expect(HexColorSchema.safeParse("8B30EC").success).toBe(false)
		expect(HexColorSchema.safeParse("#fff").success).toBe(false)
		expect(HexColorSchema.safeParse("purple").success).toBe(false)
	})
})

describe("ExpectedSessionSignerCountSchema", () => {
	it("accepts signer counts of 1 or more with no upper cap", () => {
		expect(ExpectedSessionSignerCountSchema.safeParse(1).success).toBe(true)
		expect(ExpectedSessionSignerCountSchema.safeParse(2).success).toBe(true)
		expect(ExpectedSessionSignerCountSchema.safeParse(10).success).toBe(true)
		expect(ExpectedSessionSignerCountSchema.safeParse(101).success).toBe(true)
	})

	it("rejects counts below 1 or non-integers", () => {
		expect(ExpectedSessionSignerCountSchema.safeParse(0).success).toBe(false)
		expect(ExpectedSessionSignerCountSchema.safeParse(2.5).success).toBe(false)
	})
})

describe("resolveSplitBookingClientChildId", () => {
	const enp = { role: "enp" as const, scheduledAt: "2026-10-14T10:00:00.000Z" }
	const client1 = { role: "principal" as const, scheduledAt: "2026-10-14T08:00:00.000Z" }
	const client2 = { role: "principal" as const, scheduledAt: "2026-10-14T09:00:00.000Z" }
	const parentSlots = [enp, client1, client2]

	it("picks the child for the first principal slot (booking client)", () => {
		expect(
			resolveSplitBookingClientChildId(parentSlots, [
				{ id: "child_b", sessionSignerSlots: [enp, client2] },
				{ id: "child_a", sessionSignerSlots: [enp, client1] },
			])
		).toBe("child_a")
	})

	it("returns null when the booking client's child is not in the list", () => {
		expect(
			resolveSplitBookingClientChildId(parentSlots, [
				{ id: "child_b", sessionSignerSlots: [enp, client2] },
			])
		).toBeNull()
	})

	it("returns null for witness-only bookings", () => {
		const witness = { role: "witness" as const, scheduledAt: "2026-10-14T08:00:00.000Z" }
		expect(
			resolveSplitBookingClientChildId(
				[enp, witness],
				[{ id: "child_w", sessionSignerSlots: [enp, witness] }]
			)
		).toBeNull()
	})
})

describe("preferredQuotedSessionSignerRoles", () => {
	it("uses the longer document and does not let a 2-signer line add a witness", () => {
		expect(
			preferredQuotedSessionSignerRoles({
				lines: [
					{
						signingMode: "live",
						sessionSignerRoles: ["enp", "principal", "principal"],
						expectedSessionSignerCount: 3,
					},
					{
						signingMode: "live",
						sessionSignerRoles: ["enp", "principal"],
						expectedSessionSignerCount: 2,
					},
				],
				requestExpectedSessionSignerCount: 3,
				requestSessionSignerRoles: ["enp", "principal", "principal"],
			})
		).toEqual(["enp", "principal", "principal"])
	})

	it("keeps a longer stored session witness when every document is shorter", () => {
		expect(
			preferredQuotedSessionSignerRoles({
				lines: [
					{
						signingMode: "live",
						sessionSignerRoles: ["enp", "principal"],
						expectedSessionSignerCount: 2,
					},
				],
				requestExpectedSessionSignerCount: 3,
				requestSessionSignerRoles: ["enp", "principal", "witness"],
			})
		).toEqual(["enp", "principal", "witness"])
	})

	it("states the hybrid minimum only for a session under 3", () => {
		expect(hybridSessionSignerMinimumMessage(2)).toMatch(/at least 3 signers/)
		expect(hybridSessionSignerMinimumMessage(3)).toBeNull()
	})
})
