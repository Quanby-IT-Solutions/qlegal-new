import {
	fillPartyAddresses,
	sealCompletionPatch,
	type SealDerivedFields,
} from "./complete-registry-act-on-qsign-seal"
import {
	loadSealedQsignPdfBytes,
	sealedQsignPackageFileId,
	sealedQsignScFile,
} from "./load-sealed-qsign-pdf"
import {
	MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES,
	monthlyBookUploadGateFromRows,
} from "./monthly-book-upload-gate"

/** QUA-614 AC1 to AC4, the pure parts. The database and render parts are in the .postgres.spec. */

const SCHEDULED = new Date("2026-11-14T01:00:00.000Z")
const SEALED = new Date("2026-11-14T03:00:00.000Z")
const DAY = 86_400_000
const ADDRESS = { homeStreet: "12 Rizal St", barangay: "Poblacion", cityProvince: "Makati City" }

const derived: SealDerivedFields = {
	parties: [
		{
			name: "Ada Lovelace",
			role: "Principal",
			userId: "p1",
			email: "ada@example.com",
			address: ADDRESS,
		},
		{ name: "Atty. Elena Cruz", role: "Notary", userId: "enp-1" },
	],
	feePhp: 800,
	feeRemarks: null,
	title: "Special Power of Attorney",
	reservedExecutedAt: SCHEDULED,
}

const reserved = {
	completionStatus: "incomplete" as const,
	incompleteReason: "Awaiting notarization session",
	incompleteCircumstances: null,
	parties: [] as { name: string; role: string }[],
	feePhp: null,
	feeRemarks: null,
	title: "Document awaiting notarization",
	executedAt: SCHEDULED,
	storageExpiresAt: new Date(SCHEDULED.getTime() + 90 * DAY),
	createdAt: SCHEDULED,
}

describe("AC1 sealed QSIGN bytes", () => {
	const pdf = Buffer.from("%PDF-1.7 sealed")

	it("finds the package only on a completed QSIGN project", () => {
		expect(
			sealedQsignPackageFileId({
				signingProvider: "qsign",
				status: "completed",
				notarizedFileObjectId: "f1",
			})
		).toBe("f1")
		for (const project of [
			{ signingProvider: "doconchain", status: "completed", notarizedFileObjectId: "f1" },
			{ signingProvider: "qsign", status: "pending_signatures", notarizedFileObjectId: "f1" },
			{ signingProvider: "qsign", status: "completed", notarizedFileObjectId: null },
			{ signingProvider: "qsign", status: "completed", notarizedFileObjectId: "  " },
			null,
		]) {
			expect(sealedQsignPackageFileId(project)).toBeNull()
		}
	})

	it("reads the bytes through the storage reader and never fetches", async () => {
		const read = jest.fn(async () => pdf)
		const fetchSpy = jest.spyOn(globalThis, "fetch")
		const bytes = await loadSealedQsignPdfBytes(
			{ signingProvider: "qsign", status: "completed", notarizedFileObjectId: "f1" },
			read
		)
		expect(bytes).toEqual({
			bytes: pdf,
			fileObjectId: "f1",
			kind: "notarized_fallback",
			encrypted: false,
		})
		expect(read).toHaveBeenCalledWith("f1")
		expect(fetchSpy).not.toHaveBeenCalled()
		fetchSpy.mockRestore()
	})

	it("returns null, without throwing, for empty, non-PDF or unreadable packages", async () => {
		const project = { signingProvider: "qsign", status: "completed", notarizedFileObjectId: "f1" }
		const errors: string[] = []
		expect(
			await loadSealedQsignPdfBytes(
				project,
				async () => Buffer.alloc(0),
				m => errors.push(m)
			)
		).toBeNull()
		expect(
			await loadSealedQsignPdfBytes(
				project,
				async () => Buffer.from("<html>"),
				m => errors.push(m)
			)
		).toBeNull()
		expect(
			await loadSealedQsignPdfBytes(
				project,
				async () => Promise.reject(new Error("gone")),
				m => errors.push(m)
			)
		).toBeNull()
		expect(errors).toHaveLength(3)
	})

	it("does not read storage for a non-QSIGN project", async () => {
		const read = jest.fn()
		expect(
			await loadSealedQsignPdfBytes(
				{ signingProvider: "doconchain", status: "completed", notarizedFileObjectId: "f1" },
				read
			)
		).toBeNull()
		expect(read).not.toHaveBeenCalled()
	})
})

describe("Supreme Court PDF/A copy", () => {
	const sc = Buffer.from("%PDF-1.7 sc copy")
	const user = Buffer.from("%PDF-1.7 user copy")
	const sealed = {
		signingProvider: "qsign",
		status: "completed",
		notarizedFileObjectId: "user-1",
		scPdfaFileObjectId: "sc-1",
	}

	it("prefers the SC copy and falls back to the user copy", () => {
		expect(sealedQsignScFile(sealed)).toEqual({ fileObjectId: "sc-1", kind: "sc_pdfa" })
		expect(sealedQsignScFile({ ...sealed, scPdfaFileObjectId: null })).toEqual({
			fileObjectId: "user-1",
			kind: "notarized_fallback",
		})
		expect(sealedQsignScFile({ ...sealed, status: "pending_signatures" })).toBeNull()
		// The user copy id is unchanged by the SC copy.
		expect(sealedQsignPackageFileId(sealed)).toBe("user-1")
	})

	it("reads the SC copy when it exists", async () => {
		const read = jest.fn(async (id: string) => (id === "sc-1" ? sc : user))
		const loaded = await loadSealedQsignPdfBytes(sealed, read)
		expect(loaded).toEqual({ bytes: sc, fileObjectId: "sc-1", kind: "sc_pdfa", encrypted: false })
		expect(read).toHaveBeenCalledTimes(1)
	})

	it("falls back to the user copy when the SC copy cannot be read", async () => {
		const errors: string[] = []
		const loaded = await loadSealedQsignPdfBytes(
			sealed,
			async id => (id === "sc-1" ? Promise.reject(new Error("gone")) : user),
			m => errors.push(m)
		)
		expect(loaded).toMatchObject({ fileObjectId: "user-1", kind: "notarized_fallback" })
		expect(errors).toHaveLength(1)
	})

	it("flags an encrypted user copy so the sync can refuse it", async () => {
		const encrypted = Buffer.from("%PDF-1.7\ntrailer\n<< /Encrypt 9 0 R >>\n")
		const loaded = await loadSealedQsignPdfBytes(
			{ ...sealed, scPdfaFileObjectId: null },
			async () => encrypted
		)
		expect(loaded).toMatchObject({ kind: "notarized_fallback", encrypted: true })
	})
})

describe("AC2 monthly gate message", () => {
	it("blocks failed and missing_pdf only", () => {
		expect(MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES).toEqual(["failed", "missing_pdf"])
		const row = (status: string | null) => ({
			actNumber: "A-1",
			entryNumber: "1-001-11-2026",
			scUploadStatus: status,
		})
		expect(monthlyBookUploadGateFromRows([row("uploaded"), row(null)], "November 2026")).toBeNull()
		expect(monthlyBookUploadGateFromRows([row("failed")], "November 2026")).toMatch(
			/1 entry in November 2026 has no uploaded notarized document.*1-001-11-2026.*Retry the document upload for it first/
		)
	})

	it("names up to five entries and counts the rest", () => {
		const rows = Array.from({ length: 7 }, (_, i) => ({
			actNumber: `A-${i}`,
			entryNumber: null,
			scUploadStatus: "missing_pdf",
		}))
		const message = monthlyBookUploadGateFromRows(rows, "November 2026")!
		expect(message).toContain("7 entries")
		expect(message).toContain("A-0, A-1, A-2, A-3, A-4, +2 more")
		expect(message).not.toContain("A-5")
	})
})

describe("AC3 executedAt follows the seal", () => {
	it("replaces the reserved date and the storage window that came from it", () => {
		const patch = sealCompletionPatch(reserved, derived, SEALED, "seal")!
		expect(patch.executedAt).toBe(SEALED)
		expect(patch.storageExpiresAt).toEqual(new Date(SEALED.getTime() + 90 * DAY))
		expect(patch.updatedAt).toBe(SEALED)
	})

	it("keeps an extended storage window", () => {
		const extended = new Date(SCHEDULED.getTime() + 365 * DAY)
		const patch = sealCompletionPatch(
			{ ...reserved, storageExpiresAt: extended },
			derived,
			SEALED,
			"seal"
		)!
		expect(patch.executedAt).toBe(SEALED)
		expect(patch.storageExpiresAt).toBeUndefined()
	})

	it("keeps a date a notary set", () => {
		const set = new Date("2026-11-10T05:00:00.000Z")
		const patch = sealCompletionPatch({ ...reserved, executedAt: set }, derived, SEALED, "seal")!
		expect(patch.executedAt).toBeUndefined()
	})

	it("uses the creation time as the placeholder when the appointment had no time", () => {
		const created = new Date("2026-11-14T00:59:59.000Z")
		const row = { ...reserved, executedAt: new Date(created.getTime() + 500), createdAt: created }
		expect(
			sealCompletionPatch(row, { ...derived, reservedExecutedAt: null }, SEALED, "seal")!.executedAt
		).toBe(SEALED)
		const edited = { ...row, executedAt: new Date("2026-11-12T00:00:00.000Z") }
		expect(
			sealCompletionPatch(edited, { ...derived, reservedExecutedAt: null }, SEALED, "seal")!
				.executedAt
		).toBeUndefined()
	})

	it("does not cross a Manila month boundary", () => {
		const october = new Date("2026-10-31T10:00:00.000Z")
		const row = { ...reserved, executedAt: october, createdAt: october }
		const patch = sealCompletionPatch(
			row,
			{ ...derived, reservedExecutedAt: october },
			new Date("2026-10-31T17:00:00.000Z"), // 1 November in Manila
			"seal"
		)!
		expect(patch.executedAt).toBeUndefined()
	})

	it("is idempotent: once set to sealedAt, a re-seal changes nothing", () => {
		const first = sealCompletionPatch(reserved, derived, SEALED, "seal")!
		const after = { ...reserved, ...first, parties: derived.parties }
		expect(sealCompletionPatch(after, derived, new Date(SEALED.getTime() + DAY), "seal")).toBeNull()
	})

	it("repair stamps updatedAt with its own time but executedAt with the project's sealedAt", () => {
		const ranAt = new Date("2026-11-20T00:00:00.000Z")
		const patch = sealCompletionPatch(reserved, derived, ranAt, "repair", SEALED)!
		expect(patch.executedAt).toBe(SEALED)
		expect(patch.updatedAt).toBe(ranAt)
	})
})

describe("AC4 party addresses", () => {
	const existing = [{ name: "Ada Lovelace", role: "Principal", userId: "p1" }]

	it("fills a missing address by account id, then email, then name", () => {
		expect(fillPartyAddresses(existing, derived.parties)![0]!.address).toEqual(ADDRESS)
		expect(
			fillPartyAddresses(
				[{ name: "A. Lovelace", role: "Principal", email: "ADA@example.com" }],
				derived.parties
			)![0]!.address
		).toEqual(ADDRESS)
		expect(
			fillPartyAddresses([{ name: "  ada   lovelace ", role: "Principal" }], derived.parties)![0]!
				.address
		).toEqual(ADDRESS)
	})

	it("never overwrites an address a notary entered, and never gives the notary one", () => {
		const typed = { homeStreet: "Typed", barangay: "Typed", cityProvince: "Typed" }
		expect(
			fillPartyAddresses(
				[{ name: "Ada Lovelace", role: "Principal", address: typed }],
				derived.parties
			)
		).toBeNull()
		expect(
			fillPartyAddresses([{ name: "Atty. Elena Cruz", role: "Notary" }], derived.parties)
		).toBeNull()
	})

	it("returns null when nothing changes or there is no address to give", () => {
		expect(
			fillPartyAddresses(existing, [{ name: "Ada Lovelace", role: "Principal", userId: "p1" }])
		).toBeNull()
		expect(fillPartyAddresses("not a list", derived.parties)).toBeNull()
		expect(fillPartyAddresses([], derived.parties)).toBeNull()
	})

	it("the seal patch fills addresses on real parties and is then a no-op", () => {
		const row = {
			...reserved,
			parties: existing,
			title: "Kept",
			feePhp: 800,
			executedAt: SEALED,
			storageExpiresAt: new Date(SEALED.getTime() + 90 * DAY),
		}
		const patch = sealCompletionPatch(
			{ ...row, completionStatus: "completed", incompleteReason: null },
			derived,
			SEALED,
			"seal"
		)!
		expect(patch.parties).toEqual([{ ...existing[0], address: ADDRESS }])
		const done = {
			...row,
			completionStatus: "completed" as const,
			incompleteReason: null,
			parties: patch.parties!,
		}
		expect(sealCompletionPatch(done, derived, SEALED, "seal")).toBeNull()
	})

	it("a completed act is not pulled back by a new patch", () => {
		const patch = sealCompletionPatch(
			{ ...reserved, completionStatus: "completed", incompleteReason: null },
			derived,
			SEALED,
			"seal"
		)!
		expect(patch.completionStatus).toBeUndefined()
	})
})
