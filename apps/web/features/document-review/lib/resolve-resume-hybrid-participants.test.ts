import { describe, expect, it } from "vitest"

import { resolveResumeHybridParticipants } from "./resolve-resume-hybrid-participants"

const row = (email: string) => ({
	role: "witness" as const,
	email,
	appearanceMode: "remote" as const,
	modeEdited: false,
})

describe("resolveResumeHybridParticipants", () => {
	it("passes participants through when there is no conflict", () => {
		expect(resolveResumeHybridParticipants([row("a@x.com")], "me@x.com")).toEqual({
			ok: true,
			participants: [row("a@x.com")],
			removedOwnEmail: false,
		})
	})

	it("strips the signed-in account's own email (case-insensitive) and continues", () => {
		expect(
			resolveResumeHybridParticipants([row("ME@x.com"), row("a@x.com")], " me@X.com ")
		).toEqual({ ok: true, participants: [row("a@x.com")], removedOwnEmail: true })
	})

	it("continues with zero participants when only the own email was listed", () => {
		expect(resolveResumeHybridParticipants([row("me@x.com")], "me@x.com")).toEqual({
			ok: true,
			participants: [],
			removedOwnEmail: true,
		})
	})

	it("fails on invalid emails", () => {
		const r = resolveResumeHybridParticipants([row("nope")], "me@x.com")
		expect(r.ok).toBe(false)
	})

	it("fails on duplicate emails", () => {
		const r = resolveResumeHybridParticipants([row("a@x.com"), row("A@x.com")], "me@x.com")
		expect(r.ok).toBe(false)
	})
})
