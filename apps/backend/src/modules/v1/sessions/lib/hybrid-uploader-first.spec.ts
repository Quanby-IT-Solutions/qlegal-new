import { pinHybridUploaderFirst } from "./hybrid-uploader-first"

const signers = [{ userId: "witness" }, { userId: "guest" }, { userId: "client" }]

describe("pinHybridUploaderFirst", () => {
	it("moves the hybrid booking client first and keeps the rest in order", () => {
		expect(
			pinHybridUploaderFirst(signers, { sessionMode: "hybrid", clientUserId: "client" }).map(
				s => s.userId
			)
		).toEqual(["client", "witness", "guest"])
	})

	it("leaves remote and in-person orders untouched", () => {
		for (const sessionMode of ["remote", "in_person"]) {
			expect(pinHybridUploaderFirst(signers, { sessionMode, clientUserId: "client" })).toBe(signers)
		}
	})

	it("leaves the order alone when the client is not a signer", () => {
		expect(
			pinHybridUploaderFirst(signers, { sessionMode: "hybrid", clientUserId: "someone-else" })
		).toBe(signers)
		expect(pinHybridUploaderFirst(signers, { sessionMode: "hybrid", clientUserId: null })).toBe(
			signers
		)
	})
})
