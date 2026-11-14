import { shouldShowAddSigners } from "./add-signers-visibility"

const ready = {
	canManageSigning: true,
	hasDoconchainProject: true,
	plotCompleted: false,
	presignedEnpDoconchain: false,
	signerUserIdsLength: 0,
}

describe("shouldShowAddSigners", () => {
	it("is available for a live document before anyone is assigned", () => {
		expect(shouldShowAddSigners(ready)).toBe(true)
	})

	it("hides on a live document once signers are assigned (unchanged)", () => {
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 2 })).toBe(false)
	})

	it("is available for a pure pre-signed document even when no one is assigned yet", () => {
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 0,
			})
		).toBe(true)
	})

	it("is available for a mixed pre-signed document, including after some people are already on it", () => {
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
			})
		).toBe(true)
	})

	it("hides after plot is confirmed, and when the viewer cannot manage signing", () => {
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, plotCompleted: true })
		).toBe(false)
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, canManageSigning: false })
		).toBe(false)
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, hasDoconchainProject: false })
		).toBe(false)
	})
})
