import { afterEach, describe, expect, it } from "vitest"

import type { QuicksignProject } from "@repo/contracts"

import {
	buildIenSessionHref,
	clearIenSessionDeepLinkAction,
	isIenSessionDeepLinkTarget,
	parseIenSessionDeepLink,
	pickDeepLinkedProject,
	readIenSessionDeepLink,
	shouldRedirectEnpToIenSession,
} from "./ien-session-deep-link"

function project(overrides: Partial<QuicksignProject>): QuicksignProject {
	return {
		id: "qs-1",
		status: "draft",
		appointmentId: null,
		documentFileId: "file-1",
		signingComplete: false,
		completedAt: null,
		...overrides,
	} as QuicksignProject
}

describe("ien-session deep link", () => {
	afterEach(() => window.history.replaceState(null, "", "/"))

	it("builds and parses the link (same format as the backend's)", () => {
		const href = buildIenSessionHref({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			action: "enp-sign",
		})
		expect(href).toBe("/ien-session?appointmentId=apt-1&documentFileId=file-1&action=enp-sign")
		expect(parseIenSessionDeepLink(href.split("?")[1])).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			action: "enp-sign",
		})
		expect(parseIenSessionDeepLink("appointmentId=apt-1&action=other")).toEqual({
			appointmentId: "apt-1",
			documentFileId: null,
			action: null,
		})
		expect(parseIenSessionDeepLink("documentFileId=file-1")).toBeNull()
		expect(parseIenSessionDeepLink("")).toBeNull()
	})

	it("reads the link only on /ien-session and strips the action", () => {
		window.history.replaceState(null, "", "/appointments?appointmentId=apt-1")
		expect(readIenSessionDeepLink()).toBeNull()
		window.history.replaceState(
			null,
			"",
			"/ien-session?appointmentId=apt-1&documentFileId=file-1&action=enp-sign"
		)
		expect(readIenSessionDeepLink()?.action).toBe("enp-sign")
		clearIenSessionDeepLinkAction()
		expect(window.location.search).toBe("?appointmentId=apt-1&documentFileId=file-1")
		expect(readIenSessionDeepLink()).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			action: null,
		})
	})

	it("picks that document's resumable project, else one in that appointment", () => {
		const other = project({ id: "qs-other", appointmentId: "apt-2", documentFileId: "file-1" })
		const first = project({ id: "qs-a", appointmentId: "apt-1", documentFileId: "file-0" })
		const target = project({ id: "qs-b", appointmentId: "apt-1", documentFileId: "file-1" })
		const done = project({
			id: "qs-done",
			appointmentId: "apt-1",
			documentFileId: "file-9",
			signingComplete: true,
		})
		const link = { appointmentId: "apt-1", documentFileId: "file-1", action: null }
		expect(pickDeepLinkedProject([other, first, target], link)?.id).toBe("qs-b")
		expect(
			pickDeepLinkedProject([other, first, target], { ...link, documentFileId: "file-x" })?.id
		).toBe("qs-a")
		expect(pickDeepLinkedProject([other, done], { ...link, documentFileId: "file-9" })).toBeNull()
		expect(pickDeepLinkedProject([first], null)).toBeNull()
	})

	it("matches the target card by document (and appointment once linked)", () => {
		const link = { appointmentId: "apt-1", documentFileId: "file-1", action: "enp-sign" as const }
		expect(
			isIenSessionDeepLinkTarget(link, { appointmentId: "apt-1", documentFileId: "file-1" })
		).toBe(true)
		expect(
			isIenSessionDeepLinkTarget(link, { appointmentId: null, documentFileId: "file-1" })
		).toBe(true)
		expect(
			isIenSessionDeepLinkTarget(link, { appointmentId: "apt-2", documentFileId: "file-1" })
		).toBe(false)
		expect(
			isIenSessionDeepLinkTarget(link, { appointmentId: "apt-1", documentFileId: "file-2" })
		).toBe(false)
		expect(
			isIenSessionDeepLinkTarget(null, { appointmentId: "apt-1", documentFileId: "file-1" })
		).toBe(false)
	})

	it("redirects only the appointment's ENP, in person, for QSign documents", () => {
		const base = {
			viewerIsAppointmentEnp: true,
			sessionMode: "in_person",
			qsignSigning: true,
			documentFileId: "file-1",
		}
		expect(shouldRedirectEnpToIenSession(base)).toBe(true)
		expect(shouldRedirectEnpToIenSession({ ...base, viewerIsAppointmentEnp: false })).toBe(false)
		expect(shouldRedirectEnpToIenSession({ ...base, sessionMode: "hybrid" })).toBe(false)
		expect(shouldRedirectEnpToIenSession({ ...base, qsignSigning: false })).toBe(false)
		expect(shouldRedirectEnpToIenSession({ ...base, documentFileId: "" })).toBe(false)
	})
})
