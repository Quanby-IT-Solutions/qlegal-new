import {
	documentFileObjectIdOfAct,
	SEAL_REPAIRABLE_INCOMPLETE_REASONS,
	sealCompletionPatch,
	type SealDerivedFields,
} from "./complete-registry-act-on-qsign-seal"
import {
	isSealedQsignProject,
	pickQuicksignProjectForRegistryPopulate,
} from "./registry-act-populate-guard"

/** QUA-609 AC1/AC3/AC5, the pure parts. The database parts are in the .postgres.spec. */

const SEALED_AT = new Date("2026-11-14T03:00:00.000Z")
const DERIVED: SealDerivedFields = {
	parties: [
		{ name: "Ada Lovelace", role: "Principal", userId: "principal-1", email: "ada@example.com" },
		{ name: "Dr. Elena Cruz", role: "Notary", userId: "enp-1" },
	],
	feePhp: 800,
	feeRemarks: "Includes eDST",
	title: "Special Power of Attorney",
}

const reserved = {
	completionStatus: "incomplete" as const,
	incompleteReason: "Awaiting notarization session",
	incompleteCircumstances: null,
	parties: [] as { name: string; role: string }[],
	feePhp: null,
	feeRemarks: null,
	title: "Document awaiting notarization",
}

describe("sealCompletionPatch (AC1)", () => {
	it("completes a reserved act, clears reason and circumstances, fills parties, fee and title", () => {
		const patch = sealCompletionPatch(reserved, DERIVED, SEALED_AT, "seal")
		expect(patch).toEqual({
			completionStatus: "completed",
			incompleteReason: null,
			incompleteCircumstances: null,
			parties: DERIVED.parties,
			feePhp: 800,
			feeRemarks: "Includes eDST",
			title: "Special Power of Attorney",
			updatedAt: SEALED_AT,
		})
	})

	it("stamps updatedAt with the Date it is given, never SQL now()", () => {
		const patch = sealCompletionPatch(reserved, DERIVED, SEALED_AT, "seal")!
		expect(patch.updatedAt).toBe(SEALED_AT)
		expect(patch.updatedAt).toBeInstanceOf(Date)
	})

	it("clears any incomplete reason on seal, including one a session left behind", () => {
		for (const incompleteReason of [
			...SEAL_REPAIRABLE_INCOMPLETE_REASONS,
			"Signer left the session",
		]) {
			const patch = sealCompletionPatch(
				{ ...reserved, incompleteReason },
				DERIVED,
				SEALED_AT,
				"seal"
			)
			expect(patch).toMatchObject({ completionStatus: "completed", incompleteReason: null })
		}
		const withCircumstances = sealCompletionPatch(
			{ ...reserved, incompleteCircumstances: "Principal unreachable" as never },
			DERIVED,
			SEALED_AT,
			"seal"
		)
		expect(withCircumstances).toMatchObject({ incompleteCircumstances: null })
	})

	it("keeps parties, fee and title that are already real", () => {
		const patch = sealCompletionPatch(
			{
				...reserved,
				parties: [{ name: "Existing Party", role: "Principal" }],
				feePhp: 0,
				feeRemarks: "Waived",
				title: "Edited title",
			},
			DERIVED,
			SEALED_AT,
			"seal"
		)
		expect(patch).toEqual({
			completionStatus: "completed",
			incompleteReason: null,
			incompleteCircumstances: null,
			updatedAt: SEALED_AT,
		})
	})

	it("treats a Pending-only party list and a blank title as missing", () => {
		const patch = sealCompletionPatch(
			{ ...reserved, parties: [{ name: "Pending", role: "Principal" }], title: "  " },
			DERIVED,
			SEALED_AT,
			"seal"
		)
		expect(patch?.parties).toEqual(DERIVED.parties)
		expect(patch?.title).toBe("Special Power of Attorney")
	})

	it("is idempotent: the act it produced needs no second patch", () => {
		const first = sealCompletionPatch(reserved, DERIVED, SEALED_AT, "seal")!
		const after = {
			completionStatus: first.completionStatus!,
			incompleteReason: first.incompleteReason ?? null,
			incompleteCircumstances: first.incompleteCircumstances ?? null,
			parties: first.parties!,
			feePhp: first.feePhp!,
			feeRemarks: first.feeRemarks!,
			title: first.title!,
		}
		expect(sealCompletionPatch(after, DERIVED, new Date("2026-11-15T00:00:00Z"), "seal")).toBeNull()
		expect(
			sealCompletionPatch(after, DERIVED, new Date("2026-11-15T00:00:00Z"), "repair")
		).toBeNull()
	})

	it("never regresses: no patch ever writes incomplete, and a void act is untouched", () => {
		const void_ = { ...reserved, completionStatus: "void" as const, incompleteReason: null }
		expect(sealCompletionPatch(void_, DERIVED, SEALED_AT, "seal")).toBeNull()
		expect(sealCompletionPatch(void_, DERIVED, SEALED_AT, "repair")).toBeNull()
		for (const status of ["incomplete", "completed"] as const) {
			const patch = sealCompletionPatch(
				{ ...reserved, completionStatus: status },
				DERIVED,
				SEALED_AT,
				"seal"
			)
			expect(patch?.completionStatus ?? "completed").toBe("completed")
		}
	})

	it("leaves a completed act's status alone and only fills what is missing", () => {
		const done = {
			...reserved,
			completionStatus: "completed" as const,
			incompleteReason: null,
			parties: DERIVED.parties,
			feePhp: 800,
			feeRemarks: "x",
			title: "Real title",
		}
		expect(sealCompletionPatch(done, DERIVED, SEALED_AT, "seal")).toBeNull()
		const noFee = sealCompletionPatch({ ...done, feePhp: null }, DERIVED, SEALED_AT, "seal")
		expect(noFee).toEqual({ feePhp: 800, updatedAt: SEALED_AT })
	})
})

describe("sealCompletionPatch in repair mode (AC3)", () => {
	it.each(SEAL_REPAIRABLE_INCOMPLETE_REASONS)("completes an act stuck on %s", reason => {
		const patch = sealCompletionPatch(
			{ ...reserved, incompleteReason: reason },
			DERIVED,
			SEALED_AT,
			"repair"
		)
		expect(patch).toMatchObject({ completionStatus: "completed", incompleteReason: null })
	})

	it("does not touch an incomplete reason a notary recorded", () => {
		expect(
			sealCompletionPatch(
				{ ...reserved, incompleteReason: "Principal could not sign" },
				DERIVED,
				SEALED_AT,
				"repair"
			)
		).toBeNull()
	})

	it("does not touch completed or void acts, even with fields missing", () => {
		expect(
			sealCompletionPatch(
				{ ...reserved, completionStatus: "completed", incompleteReason: null, feePhp: null },
				DERIVED,
				SEALED_AT,
				"repair"
			)
		).toBeNull()
		expect(
			sealCompletionPatch({ ...reserved, completionStatus: "void" }, DERIVED, SEALED_AT, "repair")
		).toBeNull()
	})
})

describe("documentFileObjectIdOfAct", () => {
	it("reads the reserved description and the synced one", () => {
		expect(documentFileObjectIdOfAct("qlegal-file:file-1")).toBe("file-1")
		expect(documentFileObjectIdOfAct("qlegal-dc:uuid-1|qlegal-file:file-2|qlegal-mode:live")).toBe(
			"file-2"
		)
	})
	it("does not match a longer id that merely contains it", () => {
		expect(documentFileObjectIdOfAct("qlegal-file:file-10")).not.toBe("file-1")
	})
	it("is null without a marker", () => {
		expect(documentFileObjectIdOfAct(null)).toBeNull()
		expect(documentFileObjectIdOfAct("Fees: PHP 500")).toBeNull()
	})
})

describe("isSealedQsignProject (AC2)", () => {
	const sealed = {
		signingProvider: "qsign",
		status: "completed",
		notarizedFileObjectId: "sealed-1",
		sealedAt: SEALED_AT,
	}
	it("is true only for a qsign project with status, package file and seal time", () => {
		expect(isSealedQsignProject(sealed)).toBe(true)
		expect(isSealedQsignProject({ ...sealed, status: "pending_signatures" })).toBe(false)
		expect(isSealedQsignProject({ ...sealed, notarizedFileObjectId: null })).toBe(false)
		expect(isSealedQsignProject({ ...sealed, notarizedFileObjectId: "  " })).toBe(false)
		expect(isSealedQsignProject({ ...sealed, sealedAt: null })).toBe(false)
	})
	it("is never true for DocOnChain or DocuSign projects, even when completed with a package", () => {
		expect(isSealedQsignProject({ ...sealed, signingProvider: "doconchain" })).toBe(false)
		expect(isSealedQsignProject({ ...sealed, signingProvider: "docusign" })).toBe(false)
		expect(isSealedQsignProject({ ...sealed, signingProvider: null })).toBe(false)
	})
})

describe("pickQuicksignProjectForRegistryPopulate keeps DocOnChain order (AC5)", () => {
	const shell = { doconchainProjectUuid: null, signingMode: "live" }
	const live = { doconchainProjectUuid: "uuid-1", signingMode: "live" }
	const preSigned = { doconchainProjectUuid: null, signingMode: "pre_signed" }
	const sealedQsign = {
		doconchainProjectUuid: null,
		signingMode: "live",
		signingProvider: "qsign",
		status: "completed",
		notarizedFileObjectId: "sealed-1",
		sealedAt: SEALED_AT,
	}
	it("still prefers the row with a DocOnChain UUID, then pre-signed, then the first", () => {
		expect(pickQuicksignProjectForRegistryPopulate([shell, live])).toBe(live)
		expect(pickQuicksignProjectForRegistryPopulate([shell, preSigned])).toBe(preSigned)
		expect(pickQuicksignProjectForRegistryPopulate([shell, { ...shell }])).toBe(shell)
		expect(pickQuicksignProjectForRegistryPopulate([])).toBeNull()
	})
	it("a DocOnChain UUID still beats a sealed QSIGN row; a sealed QSIGN row beats an empty shell", () => {
		expect(pickQuicksignProjectForRegistryPopulate([sealedQsign, live])).toBe(live)
		expect(pickQuicksignProjectForRegistryPopulate([shell, sealedQsign])).toBe(sealedQsign)
	})
})
