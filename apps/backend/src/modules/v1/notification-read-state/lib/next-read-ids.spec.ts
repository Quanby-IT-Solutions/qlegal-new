import { nextReadIds } from "./next-read-ids"

describe("nextReadIds", () => {
	it("adds the read item and forgets ids that left the bell", () => {
		expect(nextReadIds(["gone", "a"], "b", ["a", "b"])).toEqual(["a", "b"])
	})

	it("does not repeat an id read twice", () => {
		expect(nextReadIds(["a", "b"], "a", ["a", "b"])).toEqual(["b", "a"])
	})
})
