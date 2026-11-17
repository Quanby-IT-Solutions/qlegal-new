import { deskAliasForRole, isTeamPlatformRole, QLEGAL_TEAM_PEER_ID } from "./staff-projection"
import { resolveSupportPeerDisplayName } from "./support-peer-display"
import {
	attachmentExtension,
	canAccessConversation,
	contentForViewer,
	conversationPeerFor,
	customerAttachmentFileName,
	isFilenameOnlyCaption,
	isTeamSideViewer,
	manilaYmd,
	previewForViewer,
	projectReplyTo,
	projectTeamMessageFields,
	staffSenderSnapshot,
} from "./team-thread"

const direct = {
	kind: "direct" as const,
	lowUserId: "a",
	highUserId: "sa1",
	customerUserId: null,
	mergedIntoConversationId: null,
}
const team = { ...direct, kind: "team" as const, customerUserId: "a" }

describe("T-008 §6.1 team threads", () => {
	it("direct threads stay participant-only, for every role", () => {
		expect(canAccessConversation({ userId: "a", platformRole: "none" }, direct)).toBe(true)
		expect(canAccessConversation({ userId: "sa2", platformRole: "super_admin" }, direct)).toBe(
			false
		)
		expect(canAccessConversation({ userId: "ops", platformRole: "maxwell" }, direct)).toBe(false)
	})

	it("team threads: the customer and any current super admin or Operations Admin", () => {
		expect(canAccessConversation({ userId: "a", platformRole: "none" }, team)).toBe(true)
		expect(canAccessConversation({ userId: "sa2", platformRole: "super_admin" }, team)).toBe(true)
		expect(canAccessConversation({ userId: "ops", platformRole: "maxwell" }, team)).toBe(true)
		for (const role of [
			"admin",
			"accounting",
			"sales",
			"warehouse",
			"secretary",
			"none",
		] as const) {
			expect(canAccessConversation({ userId: "x", platformRole: role }, team)).toBe(false)
		}
		// Demoted: the original staff participant loses access with the role.
		expect(canAccessConversation({ userId: "sa1", platformRole: "admin" }, team)).toBe(false)
	})

	it("merged legacy threads are read through the canonical thread only", () => {
		const merged = { ...team, mergedIntoConversationId: "canon" }
		expect(canAccessConversation({ userId: "sa2", platformRole: "super_admin" }, merged)).toBe(
			false
		)
		expect(canAccessConversation({ userId: "a", platformRole: "none" }, merged)).toBe(true)
	})

	it("staff face the customer; the customer faces the team participant", () => {
		expect(conversationPeerFor("ops", team)).toBe("a")
		expect(conversationPeerFor("sa1", team)).toBe("a")
		expect(conversationPeerFor("a", team)).toBe("sa1")
		expect(conversationPeerFor("a", direct)).toBe("sa1")
		expect(isTeamSideViewer("ops", team)).toBe(true)
		expect(isTeamSideViewer("a", team)).toBe(false)
		expect(isTeamSideViewer("sa1", direct)).toBe(false)
	})

	it("snapshots only team staff senders", () => {
		expect(
			staffSenderSnapshot({ email: "ops@x.test", name: " Ops ", platformRole: "maxwell" })
		).toEqual({
			senderEmailSnapshot: "ops@x.test",
			senderNameSnapshot: "Ops",
			senderRoleSnapshot: "maxwell",
		})
		expect(staffSenderSnapshot({ email: "c@x.test", name: "C", platformRole: "none" })).toEqual({
			senderEmailSnapshot: null,
			senderNameSnapshot: null,
			senderRoleSnapshot: null,
		})
	})
})

describe("T-008 §6.2 Operations Admin toward clients", () => {
	it("answers as the QLegal Tech Team, never by name", () => {
		expect(isTeamPlatformRole("maxwell")).toBe(true)
		expect(deskAliasForRole("maxwell")).toBe(QLEGAL_TEAM_PEER_ID)
		expect(resolveSupportPeerDisplayName("maxwell", "Sentinel Person")).toBe("QLegal Tech Team")
	})
})

describe("Rev 1 R5 customer attachment names", () => {
	it("uses the Manila date, a same-day ordinal and the extension rule", () => {
		// 2026-11-17 17:30 UTC is 2026-11-18 01:30 in Manila.
		const at = new Date("2026-11-17T17:30:00.000Z")
		expect(manilaYmd(at)).toBe("2026-11-18")
		expect(
			customerAttachmentFileName({
				createdAt: at,
				sameDayOrdinal: 1,
				originalName: "Juan Staff notes.PDF",
				mime: "application/pdf",
			})
		).toBe("QLegal-document-2026-11-18.pdf")
		expect(
			customerAttachmentFileName({
				createdAt: at,
				sameDayOrdinal: 2,
				originalName: "scan",
				mime: "image/jpeg",
			})
		).toBe("QLegal-document-2026-11-18-2.jpg")
		expect(
			customerAttachmentFileName({
				createdAt: at,
				sameDayOrdinal: 3,
				originalName: "x.bad-ext!",
				mime: null,
			})
		).toBe("QLegal-document-2026-11-18-3")
	})

	it("never carries the original name", () => {
		expect(attachmentExtension("Maria Staff.longextension", "image/png")).toBe("png")
		const name = customerAttachmentFileName({
			createdAt: new Date(),
			sameDayOrdinal: 1,
			originalName: "SENTINEL-Staff-Name.docx",
			mime: null,
		})
		expect(name).not.toContain("SENTINEL")
		expect(name.endsWith(".docx")).toBe(true)
	})
})

describe("T-008 §3.6 per-viewer team message fields", () => {
	const row = {
		content: "Sentinel Staff scan.pdf",
		customerFileName: "QLegal-document-2026-11-17.pdf",
		senderNameSnapshot: "Sentinel Staff",
		senderEmailSnapshot: "s@x.test",
		senderRoleSnapshot: "maxwell",
	}

	it("staff get the sender snapshot (by label) and the client-facing name", () => {
		expect(projectTeamMessageFields(row, true)).toEqual({
			staffSender: { name: "Sentinel Staff", email: "s@x.test", roleLabel: "Operations Admin" },
			customerFileName: "QLegal-document-2026-11-17.pdf",
		})
	})

	it("the customer gets the renamed filename-only caption and nothing else", () => {
		expect(projectTeamMessageFields(row, false)).toEqual({
			content: "QLegal-document-2026-11-17.pdf",
		})
		expect(projectTeamMessageFields({ ...row, content: "Please sign page 2" }, false)).toEqual({})
		expect(isFilenameOnlyCaption("Please sign page 2")).toBe(false)
		expect(isFilenameOnlyCaption("a\nb.pdf")).toBe(false)
	})
})

describe("customer-facing text (T-008 review M1)", () => {
	const row = {
		content: "Staff-internal draft v3.pdf",
		customerFileName: "QLegal-document-2026-11-17.pdf",
	}

	it("swaps a filename-only caption for the client-facing name for a customer only", () => {
		expect(contentForViewer(row, false)).toBe("QLegal-document-2026-11-17.pdf")
		expect(contentForViewer(row, true)).toBe("Staff-internal draft v3.pdf")
		expect(
			contentForViewer(
				{ content: "See the attached draft\nthanks", customerFileName: "x.pdf" },
				false
			)
		).toBe("See the attached draft\nthanks")
	})

	it("cuts previews to 100 characters after projecting", () => {
		expect(previewForViewer(row, false)).toBe("QLegal-document-2026-11-17.pdf")
		expect(previewForViewer({ content: "a".repeat(120), customerFileName: null }, false)).toBe(
			`${"a".repeat(100)}…`
		)
	})

	it("projects reply quotes and never returns the internal field", () => {
		const quote = { id: "m1", senderId: "s", ...row }
		expect(projectReplyTo(quote, false)).toEqual({
			id: "m1",
			senderId: "s",
			content: row.customerFileName,
		})
		expect(projectReplyTo(quote, true)).toEqual({ id: "m1", senderId: "s", content: row.content })
		expect(projectReplyTo(null, false)).toBeNull()
	})
})
