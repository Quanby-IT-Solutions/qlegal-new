/**
 * Verification-code generation and parsing.
 *
 * Ported with its original cases. The parsing rules are where the value is:
 * these codes are read off paper and typed back in, so every tolerated
 * transcription slip below is a support ticket that does not happen — and
 * every rejection is a code we refuse to guess at rather than resolve to the
 * wrong document.
 */

import {
	formatVerificationCode,
	generateVerificationCode,
	normalizeVerificationCode,
} from "./verification-code.js"

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

describe("generateVerificationCode", () => {
	it("produces 10 symbols from the unambiguous alphabet", () => {
		for (let i = 0; i < 200; i++) {
			const code = generateVerificationCode()
			expect(code).toHaveLength(10)
			expect([...code].every(char => ALPHABET.includes(char))).toBe(true)
		}
	})

	it("never emits the characters that are excluded for being misread", () => {
		const sample = Array.from({ length: 300 }, () => generateVerificationCode()).join("")
		expect(sample).not.toMatch(/[ILOU]/)
	})

	it("does not repeat itself in a realistic batch", () => {
		const codes = new Set(Array.from({ length: 500 }, () => generateVerificationCode()))
		expect(codes.size).toBe(500)
	})
})

describe("formatVerificationCode", () => {
	it("groups the symbols and adds the prefix", () => {
		expect(formatVerificationCode("7F3KM9D2BX")).toBe("QS-7F3KM-9D2BX")
	})

	it("round-trips with normalize", () => {
		const code = generateVerificationCode()
		expect(normalizeVerificationCode(formatVerificationCode(code))).toBe(code)
	})
})

describe("normalizeVerificationCode", () => {
	it("accepts the canonical display form", () => {
		expect(normalizeVerificationCode("QS-7F3KM-9D2BX")).toBe("7F3KM9D2BX")
	})

	it("accepts a bare code with no prefix or separators", () => {
		expect(normalizeVerificationCode("7F3KM9D2BX")).toBe("7F3KM9D2BX")
	})

	it("accepts lowercase", () => {
		expect(normalizeVerificationCode("qs-7f3km-9d2bx")).toBe("7F3KM9D2BX")
	})

	it("ignores stray separators and spaces", () => {
		expect(normalizeVerificationCode(" QS 7F3KM 9D2BX ")).toBe("7F3KM9D2BX")
		expect(normalizeVerificationCode("QS_7F3KM.9D2BX")).toBe("7F3KM9D2BX")
	})

	it("corrects the characters people type for excluded symbols", () => {
		// I and L are typed for 1, O for 0.
		expect(normalizeVerificationCode("QS-7F3KM-9DIBX")).toBe("7F3KM9D1BX")
		expect(normalizeVerificationCode("QS-7F3KM-9DLBX")).toBe("7F3KM9D1BX")
		expect(normalizeVerificationCode("QS-7F3KM-9DOBX")).toBe("7F3KM9D0BX")
	})

	it("rejects U rather than guessing a substitute", () => {
		expect(normalizeVerificationCode("QS-7F3KM-9DUBX")).toBeNull()
	})

	it("does not strip a QS that is part of the code itself", () => {
		// A bare 10-symbol code starting with QS must survive untouched —
		// stripping unconditionally would turn it into an 8-symbol reject.
		expect(normalizeVerificationCode("QS3KM9D2BX")).toBe("QS3KM9D2BX")
	})

	it("strips the prefix from a prefixed code that also starts with QS", () => {
		expect(normalizeVerificationCode("QS-QS3KM-9D2BX")).toBe("QS3KM9D2BX")
	})

	it("rejects the wrong length", () => {
		expect(normalizeVerificationCode("7F3KM9D2B")).toBeNull()
		expect(normalizeVerificationCode("7F3KM9D2BXY")).toBeNull()
		expect(normalizeVerificationCode("")).toBeNull()
	})
})
