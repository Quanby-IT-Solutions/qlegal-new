import { resolveSigningProvider } from "./resolve-signing-provider"
import type { SigningProviderId } from "./document-signing.types"

const allConfigured = () => true
const noneConfigured = () => false
const only =
	(...ids: SigningProviderId[]) =>
	(id: SigningProviderId) =>
		ids.includes(id)

describe("resolveSigningProvider (DS-PRV-1 / F-13, F-15, F-19)", () => {
	describe("an existing document follows its own history, not the setting (F-15)", () => {
		it("returns the stored provider even when the switch now says something else", () => {
			expect(
				resolveSigningProvider({
					configuredProvider: "doconchain",
					signingMode: "live",
					storedProvider: "docusign",
					isProviderConfigured: allConfigured,
				})
			).toBe("docusign")
		})

		it("returns the stored provider in the other direction too", () => {
			expect(
				resolveSigningProvider({
					configuredProvider: "docusign",
					signingMode: "live",
					storedProvider: "doconchain",
					isProviderConfigured: allConfigured,
				})
			).toBe("doconchain")
		})

		it("honours the stored provider even for pre_signed — a vendor is a fact, not a policy", () => {
			// Re-deriving a stored document's vendor from current policy is exactly
			// the bug F-15 describes, so the stored value must win outright.
			expect(
				resolveSigningProvider({
					configuredProvider: "doconchain",
					signingMode: "pre_signed",
					storedProvider: "docusign",
					isProviderConfigured: allConfigured,
				})
			).toBe("docusign")
		})

		it("ignores a stored provider that is explicitly null and falls through to policy", () => {
			expect(
				resolveSigningProvider({
					configuredProvider: "docusign",
					signingMode: "live",
					storedProvider: null,
					isProviderConfigured: allConfigured,
				})
			).toBe("docusign")
		})
	})

	describe("pre-signed never leaves DocOnChain (F-13)", () => {
		it.each(["docusign", "adobe_sign"] as SigningProviderId[])(
			"stays on doconchain for a new pre_signed project when configured=%s",
			configured => {
				expect(
					resolveSigningProvider({
						configuredProvider: configured,
						signingMode: "pre_signed",
						isProviderConfigured: allConfigured,
					})
				).toBe("doconchain")
			}
		)
	})

	describe("new work follows the setting", () => {
		it("selects the configured provider for a live project", () => {
			expect(
				resolveSigningProvider({
					configuredProvider: "docusign",
					signingMode: "live",
					isProviderConfigured: allConfigured,
				})
			).toBe("docusign")
		})

		it("treats a missing signing mode as live, matching today's helper", () => {
			for (const mode of [null, undefined]) {
				expect(
					resolveSigningProvider({
						configuredProvider: "docusign",
						signingMode: mode,
						isProviderConfigured: allConfigured,
					})
				).toBe("docusign")
			}
		})
	})

	describe("an unconfigured provider falls back rather than breaking a working flow", () => {
		it("falls back to doconchain when the configured vendor cannot authenticate", () => {
			// Preserves usesDocusignForLiveSigning()'s behaviour: it was false unless
			// DocuSign was genuinely configured.
			expect(
				resolveSigningProvider({
					configuredProvider: "docusign",
					signingMode: "live",
					isProviderConfigured: noneConfigured,
				})
			).toBe("doconchain")
		})

		it("selects the configured vendor when only that one is configured", () => {
			expect(
				resolveSigningProvider({
					configuredProvider: "docusign",
					signingMode: "live",
					isProviderConfigured: only("docusign"),
				})
			).toBe("docusign")
		})

		it("never probes configuration for doconchain itself", () => {
			const probe = jest.fn(() => false)
			expect(
				resolveSigningProvider({
					configuredProvider: "doconchain",
					signingMode: "live",
					isProviderConfigured: probe,
				})
			).toBe("doconchain")
			expect(probe).not.toHaveBeenCalled()
		})
	})

	it("reads no environment — every input is an argument, so DS-PRV-3 and per-firm selection slot in (F-19)", () => {
		const before = process.env.DOCUMENT_SIGNING_PROVIDER
		process.env.DOCUMENT_SIGNING_PROVIDER = "docusign"
		try {
			expect(
				resolveSigningProvider({
					configuredProvider: "doconchain",
					signingMode: "live",
					isProviderConfigured: allConfigured,
				})
			).toBe("doconchain")
		} finally {
			if (before === undefined) delete process.env.DOCUMENT_SIGNING_PROVIDER
			else process.env.DOCUMENT_SIGNING_PROVIDER = before
		}
	})
})
