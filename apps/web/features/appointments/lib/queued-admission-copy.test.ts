import { describe, expect, it } from "vitest"

import { QUEUED_ENP_ADMISSION_BANNER } from "./queued-admission-copy"

describe("queued admission meeting copy", () => {
	it("tells the ENP that signers join on schedule, without Call next / Queue tab language", () => {
		expect(QUEUED_ENP_ADMISSION_BANNER).toMatch(/scheduled times/i)
		expect(QUEUED_ENP_ADMISSION_BANNER).not.toMatch(/Queue tab|Call next|call them|admit/i)
	})
})
