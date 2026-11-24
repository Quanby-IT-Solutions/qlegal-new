import {
	DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE,
	toDoconchainPlotterUserMessage,
} from "./doconchain-plotter-user-message.js"

describe("toDoconchainPlotterUserMessage", () => {
	it("hides raw DocOnChain status and JSON body behind the generic message", () => {
		const msg = toDoconchainPlotterUserMessage(
			`DC plot link 500: {"message":"Failed to generate project link.","error":"Cannot read properties of null (reading 'token')"}`
		)
		expect(msg).toBe(DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE)
		expect(msg).not.toMatch(/500|token|\{|DC plot link/)
	})

	it("hides non-JSON and missing-link responses", () => {
		expect(
			toDoconchainPlotterUserMessage("DC plot link non-JSON (502): <html>Bad Gateway</html>")
		).toBe(DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE)
		expect(toDoconchainPlotterUserMessage('DC plot link missing in response: {"data":{}}')).toBe(
			DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE
		)
	})

	it("falls back to the generic message for empty errors", () => {
		expect(toDoconchainPlotterUserMessage("")).toBe(DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE)
	})

	it("keeps the throttle copy with remaining seconds for temporary cooldowns", () => {
		expect(
			toDoconchainPlotterUserMessage("enp@example.com: 429 DocOnChain rate limit; retry in ~12s")
		).toBe(
			"The signing service is temporarily busy and briefly unavailable. Please try again in about 12 seconds."
		)
	})
})
