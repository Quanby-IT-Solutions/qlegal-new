import { defaultSigningProviderForNewProjects } from "./default-signing-provider"
import { qsignEngineMode, qsignRemoteLogLine } from "./engine-mode"

const envState: { provider: string; baseUrl?: string } = { provider: "doconchain" }

jest.mock("@/config/env.config", () => ({
	env: {
		get DOCUMENT_SIGNING_PROVIDER() {
			return envState.provider
		},
		get QSIGN_API_BASE_URL() {
			return envState.baseUrl
		},
	},
}))

describe("qsignEngineMode", () => {
	afterEach(() => {
		envState.provider = "doconchain"
		envState.baseUrl = undefined
	})

	it.each([
		["qsign-remote", "remote"],
		["qsign", "in-process"],
		["docusign", null],
		["doconchain", null],
	] as const)("returns %s -> %s", (provider, mode) => {
		envState.provider = provider
		expect(qsignEngineMode()).toBe(mode)
	})

	it("stamps qsign for both engine modes and null for the other providers", () => {
		envState.provider = "qsign-remote"
		expect(defaultSigningProviderForNewProjects()).toBe("qsign")
		envState.provider = "qsign"
		expect(defaultSigningProviderForNewProjects()).toBe("qsign")
		envState.provider = "docusign"
		expect(defaultSigningProviderForNewProjects()).toBeNull()
		envState.provider = "doconchain"
		expect(defaultSigningProviderForNewProjects()).toBeNull()
	})

	it("logs only the remote host", () => {
		envState.provider = "qsign"
		envState.baseUrl = "https://qsign.example/private"
		expect(qsignRemoteLogLine()).toBeNull()

		envState.provider = "qsign-remote"
		envState.baseUrl = "https://user:secret@qsign.example:8443/private"
		expect(qsignRemoteLogLine()).toBe("QSIGN engine mode: remote (qsign.example:8443)")
	})
})
