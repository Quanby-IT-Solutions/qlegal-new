import { notifyQuicksignSealed, onQuicksignSealed } from "./quicksign-sealed-listeners"

describe("quicksign sealed listeners (RON-151)", () => {
	it("notifies every listener with de-duplicated project ids", async () => {
		const seen: string[][] = []
		const off = onQuicksignSealed(ids => {
			seen.push([...ids])
		})
		await notifyQuicksignSealed(["p1", "p1", "", "p2"])
		off()
		expect(seen).toEqual([["p1", "p2"]])
	})

	it("keeps going when one listener throws, and stops after unsubscribe", async () => {
		const calls: string[] = []
		const offBad = onQuicksignSealed(() => {
			throw new Error("boom")
		})
		const offGood = onQuicksignSealed(() => {
			calls.push("good")
		})
		await expect(notifyQuicksignSealed(["p1"])).resolves.toBeUndefined()
		offBad()
		offGood()
		await notifyQuicksignSealed(["p1"])
		expect(calls).toEqual(["good"])
	})

	it("does nothing for an empty list", async () => {
		const listener = jest.fn()
		const off = onQuicksignSealed(listener)
		await notifyQuicksignSealed([])
		off()
		expect(listener).not.toHaveBeenCalled()
	})
})
