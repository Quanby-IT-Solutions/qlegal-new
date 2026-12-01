import { readFileSync } from "node:fs"
import { join } from "node:path"

import { MID_SESSION_INCOMPLETE_REASON } from "./registry-act-populate-guard"
import {
	isRegistryActVisibleInNotarialBook,
	shouldKeepNotarialBookRow,
} from "./registry-act-book-visibility"

const awaiting = "Awaiting notarization session"

describe("isRegistryActVisibleInNotarialBook", () => {
	it("shows a completed IEN/REN act while the appointment is still in_session", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "completed",
				appointmentId: "apt-ien-1",
				appointmentStatus: "in_session",
			})
		).toBe(true)
	})

	it("shows a completed act when the IEN shell is still confirmed (no End Session / Done yet)", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "completed",
				appointmentId: "apt-ien-1",
				appointmentStatus: "confirmed",
			})
		).toBe(true)
	})

	it("hides an incomplete reserved draft while the session is still live", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: "apt-ien-1",
				appointmentStatus: "in_session",
				incompleteReason: awaiting,
			})
		).toBe(false)
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: "apt-ren-1",
				appointmentStatus: "confirmed",
				incompleteReason: MID_SESSION_INCOMPLETE_REASON,
			})
		).toBe(false)
	})

	it("shows incomplete leftover acts once the appointment has ended or been cancelled", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: "apt-1",
				appointmentStatus: "ended",
				incompleteReason: awaiting,
			})
		).toBe(true)
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: "apt-1",
				appointmentStatus: "cancelled",
				incompleteReason: awaiting,
			})
		).toBe(true)
	})

	it("shows voided acts even if the appointment has not ended", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "void",
				appointmentId: "apt-1",
				appointmentStatus: "in_session",
			})
		).toBe(true)
	})

	it("keeps appointment-less recorded incomplete acts (not mid-session drafts) visible", () => {
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: null,
				appointmentStatus: null,
				incompleteReason: "Principal left before signing",
			})
		).toBe(true)
		expect(
			isRegistryActVisibleInNotarialBook({
				completionStatus: "incomplete",
				appointmentId: null,
				appointmentStatus: null,
				incompleteReason: MID_SESSION_INCOMPLETE_REASON,
			})
		).toBe(false)
	})
})

describe("shouldKeepNotarialBookRow", () => {
	it("keeps a completed act whose principals are still the Pending placeholder", () => {
		expect(
			shouldKeepNotarialBookRow({
				completionStatus: "completed",
				appointmentStatus: "in_session",
				hideUnresolvedStamp: false,
				pendingPrincipal: true,
			})
		).toBe(true)
	})

	it("still hides an unresolved stamp shell", () => {
		expect(
			shouldKeepNotarialBookRow({
				completionStatus: "incomplete",
				appointmentStatus: "in_session",
				hideUnresolvedStamp: true,
				pendingPrincipal: true,
			})
		).toBe(false)
	})

	it("keeps cancelled reserved slots with pending principals", () => {
		expect(
			shouldKeepNotarialBookRow({
				completionStatus: "incomplete",
				appointmentStatus: "cancelled",
				hideUnresolvedStamp: false,
				pendingPrincipal: true,
			})
		).toBe(true)
	})
})

describe("registry.service wiring (BC-13)", () => {
	const source = readFileSync(join(__dirname, "..", "registry.service.ts"), "utf8")

	it("lists and counts book entries with the shared IEN/REN visibility helpers", () => {
		expect(source).toContain("notarialBookListVisibilityWhere")
		expect(source).toContain("notarialBookCompletedVisibilityWhere")
		expect(source).toContain("shouldKeepNotarialBookRow")
		expect(source).toContain("isCompletedNotarizationProject")
		expect(source).toMatch(
			/visibilityWhere\s*=\s*and\(\s*eq\(registryActs\.enpUserId,\s*enpUserId\),\s*notarialBookCompletedVisibilityWhere\(\)/
		)
	})
})
