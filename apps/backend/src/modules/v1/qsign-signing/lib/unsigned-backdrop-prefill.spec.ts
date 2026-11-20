import { unsignedBackdropPrefill } from "./unsigned-backdrop-prefill"

describe("unsignedBackdropPrefill", () => {
	it("blanks the 'Digitally signed on' line and keeps the rest", () => {
		const prefill = {
			signedStamp: "Digitally signed on 19 November 2026 / 11:30:00 (UTC+8:00)",
			swornDate: "19th day of November, 2026",
			ipLocation: "IP Geolocation: Manila",
		}
		expect(unsignedBackdropPrefill(prefill)).toEqual({
			signedStamp: "",
			swornDate: "19th day of November, 2026",
			ipLocation: "IP Geolocation: Manila",
		})
		expect(prefill.signedStamp).toMatch(/^Digitally signed on/)
	})
})
