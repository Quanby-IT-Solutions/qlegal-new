import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * BEN-3 — SEC-12, FR-SET-04, RA 10173.
 *
 * Source-contract tests, in the shape the repo already uses. The properties here are
 * structural — what is returned rather than hidden, what the server decides rather than the
 * client, what a receipt must carry — and each is a thing a later edit could quietly undo.
 */
describe("BEN-3 data-subject rights", () => {
	const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n")
	const service = read(path.join(__dirname, "privacy.service.ts"))
	const controller = read(path.join(__dirname, "privacy.controller.ts"))
	const schema = read(
		path.join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/privacy/privacy.schema.ts"
		)
	)
	const dbSchema = read(
		path.join(__dirname, "../../../../../../packages/db/src/schema.ts")
	)

	describe("consent is per purpose, not one flag per user", () => {
		it("the table is keyed on user and purpose", () => {
			// `users.termsAcceptedAt` is a single timestamp covering terms and data-privacy
			// consent together, which is why "withdraw one" had nothing to withdraw.
			expect(dbSchema).toContain('uniqueIndex("consent_records_user_purpose_idx")')
			expect(dbSchema).toContain("lawfulBasis")
			expect(dbSchema).toContain("noticeVersion")
		})

		it("withdrawal is a timestamp, not a delete", () => {
			// A consent given and later withdrawn is a different fact from one never given,
			// and only the first is auditable.
			expect(service).toContain("withdrawnAt: now")
			expect(service).not.toContain("db.delete(consentRecords)")
		})

		it("withdrawn consents are listed, not hidden", () => {
			// The screen that lists them is the one place a user can see that difference.
			expect(service).toContain("withdrawnAt: row.withdrawnAt")
			expect(service).not.toContain("isNull(consentRecords.withdrawnAt)\n\t\t\t)\n\n\t\tconst rows")
		})
	})

	describe("the server decides what may be withdrawn, and says why", () => {
		it("withdrawability is computed server-side", () => {
			// The client does not know whether a notarization is in progress and must not
			// guess: a control that offers withdrawal and then fails is worse than one that
			// explains itself.
			expect(service).toContain("isWithdrawable:")
			expect(service).toContain("hasNotarizationInProgress")
			expect(service).toContain('eq(appointments.status, "in_session")')
		})

		it("a non-consent basis is never offered as withdrawable", () => {
			// Where processing rests on a legal obligation, withdrawing changes nothing.
			expect(service).toContain('row.lawfulBasis === "consent"')
		})

		it("a refusal carries its reason", () => {
			expect(service).toContain("blockedReason")
			expect(service).toContain("IN_PROGRESS_REASON")
		})
	})

	describe("a receipt is a reference, not an animation", () => {
		it("the schema forbids a blank reference", () => {
			// The client's `DataRightReceipt.fromJson` returns null for a blank one, so a
			// receipt without a reference cannot be displayed at all.
			expect(schema).toContain("reference: z.string().min(1)")
		})

		it("a deletion receipt states what is retained", () => {
			// A request that implies everything disappears is a promise the platform cannot
			// keep: notarized documents already issued stay valid.
			expect(service).toContain("DELETION_RETENTION_NOTICE")
			expect(service).toContain("the law requires it")
		})

		it("the reference carries nothing identifying", () => {
			// Opaque and derived — no name, no email, nothing a support agent could read an
			// identity out of.
			expect(service).toContain("referenceFor")
			expect(service).not.toContain("user.email")
		})
	})

	describe("calling twice records once", () => {
		it("an idempotency key returns the original receipt", () => {
			// A user who taps twice on a slow connection should not leave somebody working
			// out whether they meant to file two deletion requests.
			expect(service).toContain("eq(dataSubjectRequests.idempotencyKey, idempotencyKey)")
			expect(service).toContain("return {\n\t\t\t\t\treference: existing.reference,")
			expect(dbSchema).toContain('uniqueIndex("data_subject_requests_idempotency_idx")')
		})
	})

	describe("these are the caller's own rights", () => {
		it("no route accepts a user id", () => {
			// A route that accepted one would be a route that could be pointed at somebody
			// else — which is what separates this from /admin/users/soft-delete.
			expect(controller).toContain("requireUserId(session)")
			expect(schema).not.toContain("userId")
			expect(controller).not.toContain("@AllowAnonymous()")
		})
	})
})
