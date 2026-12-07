import { describe, expect, it, beforeEach } from "vitest"

import { QSIGN_ASSENT_VERSION_ID } from "./assent"
import {
	qsignAssentStorageKey,
	readStoredQsignAssent,
	signingScopeStorageKey,
	writeStoredQsignAssent,
} from "./assent-session"

describe("assent-session", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	it("round-trips the current assent version for a meeting scope", () => {
		const key = signingScopeStorageKey({
			kind: "meeting",
			appointmentId: "apt-1",
			documentFileObjectId: "file-1",
		})
		expect(qsignAssentStorageKey(key)).toContain("apt-1")
		writeStoredQsignAssent(key, QSIGN_ASSENT_VERSION_ID)
		expect(readStoredQsignAssent(key)).toBe(QSIGN_ASSENT_VERSION_ID)
	})

	it("ignores unknown assent versions", () => {
		const key = signingScopeStorageKey({ kind: "quicksign", quicksignProjectId: "proj-1" })
		writeStoredQsignAssent(key, "other-version")
		expect(readStoredQsignAssent(key)).toBeNull()
	})
})
