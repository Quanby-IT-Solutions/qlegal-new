import { describe, expect, it } from "vitest"

import {
	DEFAULT_SIGNER_ADMISSION_MODE,
	isQueuedSignerAdmission,
	validateSignerAdmissionMode,
} from "./signer-admission-mode.js"

describe("validateSignerAdmissionMode", () => {
	it("allows shared_room for any org", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "shared_room",
				enpSubOrgKind: "personal",
				sessionMode: "remote",
			})
		).toBeNull()
	})

	it("rejects queued_1to1 for personal suborgs", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				enpSubOrgKind: "personal",
				sessionMode: "remote",
			})
		).toMatch(/enterprise/i)
	})

	it("rejects queued_1to1 without a firm suborg", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				enpSubOrgKind: null,
				sessionMode: "remote",
			})
		).toMatch(/enterprise/i)
	})

	it("rejects queued_1to1 for in-person sessions", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				enpSubOrgKind: "firm",
				sessionMode: "in_person",
			})
		).toMatch(/remote or hybrid/i)
	})

	it("allows queued_1to1 for firm remote/hybrid", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				enpSubOrgKind: "firm",
				sessionMode: "remote",
			})
		).toBeNull()
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				enpSubOrgKind: "firm",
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
