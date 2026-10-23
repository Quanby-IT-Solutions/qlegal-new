import { ORPCError } from "@orpc/server"

import {
	CLIENT_UPLOAD_PHONE_REQUIRED_MESSAGE,
	resolveClientUploadPhone,
} from "./client-upload-phone"

describe("resolveClientUploadPhone", () => {
	it("normalizes a Philippine mobile to E.164", () => {
		expect(resolveClientUploadPhone("09171234567")).toBe("+639171234567")
		expect(resolveClientUploadPhone("+63 917 123 4567")).toBe("+639171234567")
		expect(resolveClientUploadPhone("639171234567")).toBe("+639171234567")
	})

	it("rejects a missing or invalid profile number", () => {
		expect(() => resolveClientUploadPhone(null)).toThrow(ORPCError)
		expect(() => resolveClientUploadPhone("   ")).toThrow(CLIENT_UPLOAD_PHONE_REQUIRED_MESSAGE)
		expect(() => resolveClientUploadPhone("12345")).toThrow(CLIENT_UPLOAD_PHONE_REQUIRED_MESSAGE)
	})
})
