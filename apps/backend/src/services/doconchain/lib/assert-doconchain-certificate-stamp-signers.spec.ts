import { assertDoconchainCertificateStampHasPartySigners } from "./assert-doconchain-certificate-stamp-signers"

describe("assertDoconchainCertificateStampHasPartySigners", () => {
	it("allows empty signers when no parties are assigned yet", () => {
		expect(() =>
			assertDoconchainCertificateStampHasPartySigners({
				notarialTemplate: 2,
				expectedPartyCount: 0,
				resolvedSignerCount: 0,
				logContext: "test",
			})
		).not.toThrow()
	})

	it("allows empty signers when the notarial template is none", () => {
		expect(() =>
			assertDoconchainCertificateStampHasPartySigners({
				notarialTemplate: 0,
				expectedPartyCount: 5,
				resolvedSignerCount: 0,
				logContext: "test",
			})
		).not.toThrow()
	})

	it("throws when parties exist but the stamp resolved none", () => {
		expect(() =>
			assertDoconchainCertificateStampHasPartySigners({
				notarialTemplate: 2,
				expectedPartyCount: 18,
				resolvedSignerCount: 0,
				logContext: "quicksign.applyPresignedSeal",
			})
		).toThrow(/expected 18/)
	})
})
