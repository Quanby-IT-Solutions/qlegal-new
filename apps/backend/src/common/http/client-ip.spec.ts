import type { Request } from "express"

import { getClientIp } from "./client-ip"

function mockReq(overrides: Partial<Request> = {}): Request {
	return {
		headers: {},
		socket: { remoteAddress: "10.0.0.5" },
		...overrides,
	} as Request
}

describe("getClientIp", () => {
	it("RL-02 exploit: a forged X-Forwarded-For prefix has no effect", () => {
		// Attacker-controlled value in front; edge appends the address it actually observed last.
		const result = getClientIp(
			mockReq({ headers: { "x-forwarded-for": "9.9.9.9, 203.0.113.7" } })
		)
		expect(result).toBe("203.0.113.7")
		expect(result).not.toBe("9.9.9.9")
	})

	it("uses the single hop the edge appends when there is no forged prefix", () => {
		const result = getClientIp(mockReq({ headers: { "x-forwarded-for": "203.0.113.7" } }))
		expect(result).toBe("203.0.113.7")
	})

	it("falls back to the socket address when X-Forwarded-For is absent", () => {
		const result = getClientIp(mockReq())
		expect(result).toBe("10.0.0.5")
	})

	it("ignores empty entries and whitespace while still trusting the rightmost hop", () => {
		const result = getClientIp(
			mockReq({ headers: { "x-forwarded-for": " 9.9.9.9 ,  , 203.0.113.7  " } })
		)
		expect(result).toBe("203.0.113.7")
	})

	it("returns 'unknown' when neither header nor socket address is available", () => {
		const result = getClientIp(mockReq({ socket: {} as Request["socket"] }))
		expect(result).toBe("unknown")
	})
})
