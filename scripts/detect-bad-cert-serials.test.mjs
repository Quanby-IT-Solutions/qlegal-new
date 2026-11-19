import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { assertApplyAllowed } from "./detect-bad-cert-serials.mjs"

const confirmed = { QUA726_REISSUE_CONFIRM: "1" }

describe("assertApplyAllowed", () => {
	it("accepts localhost, 127.0.0.1, and [::1]", () => {
		assert.doesNotThrow(() => assertApplyAllowed("postgres://user:pw@localhost/qlegal", confirmed))
		assert.doesNotThrow(() => assertApplyAllowed("postgres://user:pw@127.0.0.1/qlegal", confirmed))
		assert.doesNotThrow(() => assertApplyAllowed("postgres://user:pw@[::1]/qlegal", confirmed))
	})

	it("uses the ?host= override and refuses a remote host", () => {
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal?host=staging.example", confirmed),
			/staging\.example/
		)
	})

	it("refuses PGHOST or PGHOSTADDR set to anything other than localhost", () => {
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
					...confirmed,
					PGHOST: "127.0.0.1",
				}),
			/PGHOST/
		)
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
					...confirmed,
					PGHOSTADDR: "10.0.0.5",
				}),
			/PGHOSTADDR/
		)
		assert.doesNotThrow(() =>
			assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
				...confirmed,
				PGHOST: "localhost",
			})
		)
	})

	it("refuses without confirmation", () => {
		assert.throws(
			() => assertApplyAllowed("postgres://user:pw@localhost/qlegal", {}),
			/QUA726_REISSUE_CONFIRM/
		)
	})
})
