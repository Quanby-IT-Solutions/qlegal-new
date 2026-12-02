import { describe, expect, it } from "vitest"

import {
	attachmentNeedsSigningProjectInitiation,
	isInitiatedQsignAttachment,
} from "./attachment-signing-project-gate"

describe("isInitiatedQsignAttachment", () => {
	it("requires both project id and qsign provider", () => {
		expect(
			isInitiatedQsignAttachment({
				quicksignProjectId: "qs-1",
				signingProvider: "qsign",
			})
		).toBe(true)
		expect(
			isInitiatedQsignAttachment({
				quicksignProjectId: "qs-1",
				signingProvider: null,
			})
		).toBe(false)
		expect(
			isInitiatedQsignAttachment({
				quicksignProjectId: null,
				signingProvider: "qsign",
			})
		).toBe(false)
	})
})

describe("attachmentNeedsSigningProjectInitiation", () => {
	it("hides Initiate when DocOnChain uuid exists", () => {
		expect(
			attachmentNeedsSigningProjectInitiation({
				doconchainProjectUuid: "dc-1",
				quicksignProjectId: null,
				signingProvider: null,
			})
		).toBe(false)
	})

	it("hides Initiate for usable qsign projects", () => {
		expect(
			attachmentNeedsSigningProjectInitiation({
				quicksignProjectId: "qs-1",
				signingProvider: "qsign",
			})
		).toBe(false)
	})

	it("shows Initiate for bootstrap draft qs (id without provider)", () => {
		expect(
			attachmentNeedsSigningProjectInitiation({
				quicksignProjectId: "qs-draft",
				signingProvider: null,
				doconchainProjectUuid: null,
			})
		).toBe(true)
	})

	it("shows Initiate when only a bare project id exists without qsign stamp", () => {
		expect(
			isInitiatedQsignAttachment({
				quicksignProjectId: "qs-1",
				signingProvider: "doconchain",
			})
		).toBe(false)
		expect(
			attachmentNeedsSigningProjectInitiation({
				quicksignProjectId: "qs-1",
				signingProvider: null,
			})
		).toBe(true)
	})

	it("shows Initiate when no project exists", () => {
		expect(
			attachmentNeedsSigningProjectInitiation({
				quicksignProjectId: null,
				signingProvider: null,
				doconchainProjectUuid: null,
			})
		).toBe(true)
	})
})
