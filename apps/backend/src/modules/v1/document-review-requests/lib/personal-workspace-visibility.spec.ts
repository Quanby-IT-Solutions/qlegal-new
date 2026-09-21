import { isVisibleInPersonalWorkspace } from "./personal-workspace-visibility"

describe("isVisibleInPersonalWorkspace", () => {
	const firmIds = new Set(["firm-1"])

	it("keeps a client-stamped personal workspace visible to the assigned ENP", () => {
		expect(isVisibleInPersonalWorkspace("client-personal", firmIds)).toBe(true)
	})

	it("keeps legacy null workspace visible", () => {
		expect(isVisibleInPersonalWorkspace(null, firmIds)).toBe(true)
	})

	it("hides firm-tagged rows in personal context", () => {
		expect(isVisibleInPersonalWorkspace("firm-1", firmIds)).toBe(false)
	})
})
