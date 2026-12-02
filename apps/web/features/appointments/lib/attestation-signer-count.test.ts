import { describe, expect, it } from "vitest"

import { attestationSignerCountFromSigners } from "./attestation-signer-count"

describe("attestationSignerCountFromSigners", () => {
	it("counts distinct principals only", () => {
		expect(attestationSignerCountFromSigners(undefined)).toBe("individual")
		expect(
			attestationSignerCountFromSigners([
				{ userId: "p-1", role: "principal" },
				{ userId: "w-1", role: "witness" },
				{ userId: "enp-1", role: "notary" },
			])
		).toBe("individual")
		expect(
			attestationSignerCountFromSigners([
				{ userId: "p-1", role: "principal" },
				{ userId: "p-1", role: "principal" },
			])
		).toBe("individual")
		expect(
			attestationSignerCountFromSigners([
				{ userId: "p-1", role: "principal" },
				{ userId: "", email: "Two@Example.test", role: "principal" },
				{ userId: "w-1", role: "witness" },
			])
		).toBe("multiple")
	})
})
