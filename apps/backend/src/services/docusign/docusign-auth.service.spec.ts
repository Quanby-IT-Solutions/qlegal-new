// `@t3-oss/env-core` is ESM and jest cannot transform it, so env.config is mocked —
// the same approach document-signing.contract.spec.ts already uses.
const envMock: { DOCUMENT_SIGNING_PROVIDER: string } = { DOCUMENT_SIGNING_PROVIDER: "doconchain" }

jest.mock("@/config/env.config", () => ({
	get env() {
		return {
			...envMock,
			DOCUSIGN_INTEGRATION_KEY: "key",
			DOCUSIGN_USER_ID: "user",
			DOCUSIGN_OAUTH_BASE_PATH: "account-d.docusign.com",
			DOCUSIGN_TIMEOUT_MS: 30_000,
		}
	},
	// Credentials stay valid across the switch — that is exactly the case this guards.
	docusignConfigured: () => true,
}))

import { DocusignAuthService } from "./docusign-auth.service"

describe("DocuSign auth refuses to mint a token for another provider", () => {
	let service: DocusignAuthService

	beforeEach(() => {
		service = new DocusignAuthService()
	})

	it("refuses when DocOnChain is the selected provider, though the credentials still work", async () => {
		envMock.DOCUMENT_SIGNING_PROVIDER = "doconchain"

		// Both public entry points reach the network only through getSession().
		await expect(service.getRestContext()).rejects.toThrow(/DOCUMENT_SIGNING_PROVIDER=doconchain/)
		await expect(service.getApiClient()).rejects.toThrow(/DocuSign must not be called/)
	})

	it("names the setting to change, so the failure is actionable", async () => {
		envMock.DOCUMENT_SIGNING_PROVIDER = "doconchain"

		await expect(service.getRestContext()).rejects.toThrow(
			/Set DOCUMENT_SIGNING_PROVIDER=docusign to use it/
		)
	})

	it("stops refusing once DocuSign is the selected provider", async () => {
		envMock.DOCUMENT_SIGNING_PROVIDER = "docusign"

		// It gets past the guard and fails further in, at the private key — proving the
		// guard is what blocked the calls above rather than the credentials. Matching on
		// the guard's own phrase, since the key error names the setting too.
		await expect(service.getRestContext()).rejects.not.toThrow(/must not be called/)
		await expect(service.getRestContext()).rejects.toThrow(/DOCUSIGN_PRIVATE_KEY/)
	})
})
