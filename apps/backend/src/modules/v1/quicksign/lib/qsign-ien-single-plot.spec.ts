import { isQsignIenSinglePlot } from "./qsign-ien-single-plot"

describe("isQsignIenSinglePlot (T-012, Ken: IEN QSign only)", () => {
	const live = { signingProvider: "qsign", preSigned: false }

	it("is true for a live QSign project in an in-person (IEN) session", () => {
		expect(isQsignIenSinglePlot(live, { sessionMode: "in_person" })).toBe(true)
	})

	it.each([
		["REN (remote)", live, { sessionMode: "remote" }],
		["hybrid", live, { sessionMode: "hybrid" }],
		["an unknown session (no appointment or review)", live, { sessionMode: null }],
		["no session row", live, undefined],
		["QSign pre-signed", { ...live, preSigned: true }, { sessionMode: "in_person" }],
		["DocOnChain", { ...live, signingProvider: "doconchain" }, { sessionMode: "in_person" }],
		["no provider", { ...live, signingProvider: null }, { sessionMode: "in_person" }],
	])("is false for %s", (_label, project, session) => {
		expect(isQsignIenSinglePlot(project, session)).toBe(false)
	})
})
