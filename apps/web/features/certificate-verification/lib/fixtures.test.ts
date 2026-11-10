import { describe, expect, it } from "vitest"

import {
	lookupCertificate,
	SAMPLE_EXPIRED_CERTIFICATE_ID,
	SAMPLE_VALID_CERTIFICATE_ID,
} from "./fixtures"

describe("sample certificate lookup", () => {
	it("accepts the undated sample ids, including a lowercase valid id", () => {
		expect(lookupCertificate(SAMPLE_VALID_CERTIFICATE_ID)?.status).toBe("valid")
		expect(lookupCertificate("sample-0001")?.id).toBe(SAMPLE_VALID_CERTIFICATE_ID)
		expect(lookupCertificate(SAMPLE_EXPIRED_CERTIFICATE_ID)?.status).toBe("invalid")
		expect(lookupCertificate("CERT-2024-001")).toBeNull()
	})
})
