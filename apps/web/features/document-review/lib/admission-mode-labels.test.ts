import { describe, expect, it } from "vitest"

import { admissionModeLabels } from "./admission-mode-labels"

describe("who the admission control says it is admitting", () => {
	/**
	 * A consultation is a client and a lawyer on a video call. Asking a lawyer to choose
	 * between "all signers together" and "one ENP, many signers" describes a notarization
	 * they are not running, for people who are not there.
	 */
	it("talks about parties and the client in a consultation", () => {
		const labels = admissionModeLabels(true)

		expect(labels.heading).toBe("Client Admission")
		expect(labels.sharedRoom).toBe("Shared room (all parties together)")
		expect(Object.values(labels).join(" ")).not.toMatch(/signer/i)
	})

	it("keeps the signers in a notarization, where they sign", () => {
		const labels = admissionModeLabels(false)

		expect(labels.heading).toBe("Signer admission (REN)")
		expect(labels.sharedRoom).toBe("Shared room (all signers together)")
		expect(labels.queued).toMatch(/join at scheduled times/i)
		expect(labels.queued).not.toMatch(/admitted by the ENP/i)
	})
})
