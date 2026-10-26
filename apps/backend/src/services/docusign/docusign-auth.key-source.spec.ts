import { Logger } from "@nestjs/common"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { DocusignAuthService } from "./docusign-auth.service"

const STALE_WINDOWS_PATH = "C:/docusign-quickstart/Quanby Legal-node.js/jwt_console_project/private.key"
const PEM = "-----BEGIN RSA PRIVATE KEY-----\\nMIIEpAIB\\n-----END RSA PRIVATE KEY-----\\n"

const mockEnv: Record<string, string | undefined> = {}
const keySource = jest.fn()

// Getters, not values: the factory is hoisted above the consts, so it must not read them yet.
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
	docusignConfigured: () => true,
	docusignPrivateKeySource: () => keySource(),
}))

/** loadPrivateKey is private; the key-resolution rules are the whole point of this suite. */
const loadKey = (svc: object): Buffer =>
	(svc as unknown as { loadPrivateKey(): Buffer }).loadPrivateKey()

describe("DocusignAuthService key resolution", () => {
	beforeEach(() => {
		for (const k of Object.keys(mockEnv)) delete mockEnv[k]
		mockEnv.DOCUMENT_SIGNING_PROVIDER = "docusign"
		jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
		jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
	})
	afterEach(() => jest.restoreAllMocks())

	it("falls back to the inline PEM when the key path is a stale dev path", () => {
		mockEnv.DOCUSIGN_PRIVATE_KEY_PATH = STALE_WINDOWS_PATH
		mockEnv.DOCUSIGN_PRIVATE_KEY = PEM
		keySource.mockReturnValue({ kind: "inline", unusablePath: STALE_WINDOWS_PATH })

		const key = loadKey(new DocusignAuthService()).toString("utf8")
		expect(key).toContain("BEGIN RSA PRIVATE KEY")
		// The escaped \n in the env value must become real newlines, or the JWT sign fails.
		expect(key).toContain("\n")
		expect(key).not.toContain("\\n")
	})

	it("reads the file when the key path is readable", () => {
		const dir = mkdtempSync(join(tmpdir(), "ds-key-"))
		const file = join(dir, "private.key")
		writeFileSync(file, "from-file")
		mockEnv.DOCUSIGN_PRIVATE_KEY_PATH = file
		mockEnv.DOCUSIGN_PRIVATE_KEY = PEM
		keySource.mockReturnValue({ kind: "path" })

		expect(loadKey(new DocusignAuthService()).toString("utf8")).toBe("from-file")
	})

	it("names the unreadable path when there is no PEM to fall back to", () => {
		mockEnv.DOCUSIGN_PRIVATE_KEY_PATH = STALE_WINDOWS_PATH
		keySource.mockReturnValue({ kind: "none", unusablePath: STALE_WINDOWS_PATH })

		expect(() => loadKey(new DocusignAuthService())).toThrow(/cannot read/i)
		expect(() => loadKey(new DocusignAuthService())).toThrow(STALE_WINDOWS_PATH)
	})

	it("warns at boot about a stale path instead of waiting for the first signing", () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		mockEnv.DOCUSIGN_PRIVATE_KEY_PATH = STALE_WINDOWS_PATH
		mockEnv.DOCUSIGN_PRIVATE_KEY = PEM
		keySource.mockReturnValue({ kind: "inline", unusablePath: STALE_WINDOWS_PATH })

		new DocusignAuthService().onModuleInit()
		expect(warn).toHaveBeenCalledWith(expect.stringContaining(STALE_WINDOWS_PATH))
	})
})
