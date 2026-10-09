import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * BEN-2 — FR-NOT-01, FR-NOT-03, FR-NOT-06, INT-08.
 *
 * Source-contract tests, in the shape `maintenance.controller.spec.ts` established: the
 * properties under test are structural — what the schema forbids, what the upsert keys on,
 * what de-registration does *not* do — and each of them is a thing a future edit could
 * quietly remove.
 */
describe("BEN-2 push registration", () => {
	const read = (file: string): string =>
		readFileSync(path.join(__dirname, file), "utf8").replace(/\r\n/g, "\n")

	const service = read("push.service.ts")
	const controller = read("push.controller.ts")
	const contract = readFileSync(
		path.join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/push/push.schema.ts"
		),
		"utf8"
	)

	describe("one row per device, never accumulating", () => {
		it("upserts on the user and device, not on the token", () => {
			// A phone whose FCM token rotates must replace its row. Keying on the token
			// would make every rotation a new row, and four rows is four notifications.
			expect(service).toContain("onConflictDoUpdate")
			expect(service).toContain("target: [pushDeviceTokens.userId, pushDeviceTokens.deviceId]")
		})

		it("registering again un-retires the device", () => {
			// Signing back in on the same handset is exactly that.
			expect(service).toContain("retiredAt: null")
		})
	})

	describe("de-registration is idempotent", () => {
		it("retires rather than deletes", () => {
			// A row that records *when* it was retired is the only way to tell a retired
			// device from one that was never seen.
			expect(service).toContain("retiredAt: new Date()")
			expect(service).not.toContain("db.delete(pushDeviceTokens)")
		})

		it("never reports not-found", () => {
			// A token already retired is a success. The app treats the call as best-effort
			// and clears its local drawer either way, so a failure on the second attempt is
			// noise about something already done.
			expect(service).not.toContain("NotFoundException")
			expect(service).toContain("return { ok: true }")
		})

		it("a fan-out never sees a retired token", () => {
			// On a shared handset a surviving token means the next person receives the last
			// person's "Your notarized document is ready".
			expect(service).toContain("isNull(pushDeviceTokens.retiredAt)")
		})
	})

	describe("registration is authenticated", () => {
		it("has no anonymous escape hatch", () => {
			// The whole point is associating a token with a user, and an anonymous caller
			// has nobody to associate it with.
			expect(controller).not.toContain("@AllowAnonymous()")
			expect(controller).toContain("requireUserId(session)")
		})
	})

	describe("the payload constraints are types, not prose", () => {
		it("has no notification block, and no field that could become one", () => {
			// FCM and APNs render a `notification` block themselves, with the sender's text,
			// on the lock screen — before the app is consulted. FR-NOT-06 forbids sensitive
			// document content there, and the app cannot redact text it never sees.
			expect(contract).not.toContain("notification:")
			expect(contract).toContain("No `notification` block")
		})

		it("route is a registry name, and the regex enforces it", () => {
			// A path arriving over the network is a path an attacker chooses.
			expect(contract).toContain("^[a-z][a-z0-9_]*$")
			expect(contract).toContain("registry name, not a path or URL")
		})

		it("category is closed to the four the app publishes", () => {
			// A payload that maps to no category is one the user cannot switch off.
			expect(contract).toContain('z.enum(["session", "document", "invitation", "account"])')
		})
	})
})
