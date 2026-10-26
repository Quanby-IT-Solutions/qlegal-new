import { describe, expect, it } from "vitest"

import {
	DEFAULT_SIGNER_ADMISSION_MODE,
	isQueuedSignerAdmission,
	validateSignerAdmissionMode,
} from "./signer-admission-mode.js"

describe("validateSignerAdmissionMode", () => {
	it("allows shared_room for any session", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "shared_room",
				sessionMode: "remote",
			})
		).toBeNull()
		expect(
			validateSignerAdmissionMode({
				mode: "shared_room",
				sessionMode: "in_person",
			})
		).toBeNull()
	})

	it("rejects queued_1to1 for in-person sessions", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "in_person",
			})
		).toMatch(/remote or hybrid/i)
	})

	it("allows queued_1to1 for remote and hybrid sessions", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "remote",
			})
		).toBeNull()
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "hybrid",
			})
		).toBeNull()
	})
})

describe("isQueuedSignerAdmission", () => {
	it("detects queued mode", () => {
		expect(isQueuedSignerAdmission("queued_1to1")).toBe(true)
		expect(isQueuedSignerAdmission(DEFAULT_SIGNER_ADMISSION_MODE)).toBe(false)
		expect(isQueuedSignerAdmission(undefined)).toBe(false)
	})
})
