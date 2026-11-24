import {
	buildDmViewerProjection,
	CLIENT_VIEW,
	DESK_ALIAS_BY_ROLE,
	deskAliasForRole,
	deskRoleForAlias,
	groupConversationsByDeskAlias,
	isStaffPlatformRole,
	projectDmMessage,
	projectDmPeerEmail,
	projectDmSenderName,
	projectDmUserId,
	QLEGAL_TEAM_PEER_ID,
} from "./staff-projection"

const roles = new Map<
	string,
	| "none"
	| "super_admin"
	| "admin"
	| "sales"
	| "accounting"
	| "warehouse"
	| "secretary"
	| "sub_org_admin"
>([
	["client", "none"],
	["sa", "super_admin"],
	["ena", "admin"],
	["sales", "sales"],
	["acc", "accounting"],
	["wh", "warehouse"],
	["sec", "secretary"],
	["soa", "sub_org_admin"],
])

describe("staff projection (T-009 Fix A)", () => {
	it("gives a non-staff viewer the team id for super admins only", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(projectDmUserId("sa", p)).toBe(QLEGAL_TEAM_PEER_ID)
		expect(projectDmUserId("client", p)).toBe("client")
	})

	it("leaves every id as stored for a staff viewer", () => {
		const p = buildDmViewerProjection("ena", roles)
		expect(p.viewerIsStaff).toBe(true)
		expect(projectDmUserId("sa", p)).toBe("sa")
	})

	it("hides any staff email from a non-staff viewer", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(projectDmPeerEmail("x@y.z", "super_admin", p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", "sales", p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", "none", p)).toBe("x@y.z")
		expect(projectDmPeerEmail("x@y.z", "super_admin", buildDmViewerProjection("sa", roles))).toBe(
			"x@y.z"
		)
	})

	it("re-labels the sender and the reply quote of a message", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(
			projectDmMessage({ senderId: "sa", replyTo: { senderId: "sa", content: "q" } }, p)
		).toEqual({
			senderId: QLEGAL_TEAM_PEER_ID,
			replyTo: { senderId: QLEGAL_TEAM_PEER_ID, content: "q" },
		})
		expect(projectDmMessage({ senderId: "client", replyTo: null }, p)).toEqual({
			senderId: "client",
			replyTo: null,
		})
	})

	it("names desks by their desk name, never the person", () => {
		expect(projectDmSenderName("Jane Staff", "super_admin")).toBe("QLegal Tech Team")
		expect(projectDmSenderName("Ana Client", "none")).toBe("Ana Client")
		expect(projectDmSenderName(null, "none")).toBe("User")
	})

	it("M3: gives a non-staff viewer one stable alias per desk, the same for every client", () => {
		const a = buildDmViewerProjection("client", roles)
		const b = buildDmViewerProjection("client2", new Map([...roles, ["client2", "none"]]))
		for (const p of [a, b]) {
			expect(projectDmUserId("sa", p)).toBe("qlegal-tech-team")
			expect(projectDmUserId("ena", p)).toBe("qlegal-ena-desk")
			expect(projectDmUserId("sales", p)).toBe("qlegal-sales-desk")
			expect(projectDmUserId("acc", p)).toBe("qlegal-accounting-desk")
			expect(projectDmUserId("wh", p)).toBe("qlegal-warehouse-desk")
		}
		// Secretaries and sub-org admins aren't desks: not aliased (M3 scope is desk roles).
		expect(projectDmUserId("sec", a)).toBe("sec")
		expect(projectDmUserId("soa", a)).toBe("soa")
	})

	it("M3: aliases resolve back to their desk role, and nothing else does", () => {
		for (const [role, alias] of Object.entries(DESK_ALIAS_BY_ROLE)) {
			expect(deskRoleForAlias(alias)).toBe(role)
			expect(deskAliasForRole(role as never)).toBe(alias)
		}
		expect(deskRoleForAlias("sa")).toBeNull()
		expect(deskRoleForAlias("__proto__")).toBeNull()
		expect(deskAliasForRole("secretary")).toBeNull()
		expect(deskAliasForRole("none")).toBeNull()
	})

	it("M3: aliases the sender, reply quote, typing and read ids of every desk", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(projectDmMessage({ senderId: "acc", replyTo: { senderId: "wh" } }, p)).toEqual({
			senderId: "qlegal-accounting-desk",
			replyTo: { senderId: "qlegal-warehouse-desk" },
		})
		// dm:typing senderUserId and dm:read readerUserId use projectDmUserId per audience.
		expect(projectDmUserId("ena", p)).toBe("qlegal-ena-desk")
	})

	it("M1 (Ken): sub_org_admin and secretary are staff and keep the full view", () => {
		expect(isStaffPlatformRole("sub_org_admin")).toBe(true)
		expect(isStaffPlatformRole("secretary")).toBe(true)
		expect(isStaffPlatformRole("none")).toBe(false)
		expect(isStaffPlatformRole(null)).toBe(false)
		for (const viewer of ["soa", "sec"]) {
			const p = buildDmViewerProjection(viewer, roles)
			expect(p.viewerIsStaff).toBe(true)
			expect(projectDmUserId("sa", p)).toBe("sa")
			expect(projectDmPeerEmail("x@y.z", "super_admin", p)).toBe("x@y.z")
		}
	})

	it("L1: the default view is the client view (fails closed)", () => {
		expect(CLIENT_VIEW.viewerIsStaff).toBe(false)
		expect(projectDmPeerEmail("x@y.z", "super_admin", CLIENT_VIEW)).toBeNull()
		// An unknown viewer (no role row) is never staff.
		expect(buildDmViewerProjection("ghost", roles).viewerIsStaff).toBe(false)
	})

	it("projectDmPeerEmail fails closed: a non-staff viewer sees the email only for role none", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(projectDmPeerEmail("x@y.z", "none", p)).toBe("x@y.z")
		for (const role of [
			"super_admin",
			"admin",
			"sales",
			"accounting",
			"warehouse",
			"secretary",
			"sub_org_admin",
		] as const) {
			expect(projectDmPeerEmail("x@y.z", role, p)).toBeNull()
		}
		// A role this code does not know yet (e.g. a new staff role) and a missing role stay hidden.
		type PeerRole = Parameters<typeof projectDmPeerEmail>[1]
		expect(projectDmPeerEmail("x@y.z", "maxwell" as unknown as PeerRole, p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", "" as unknown as PeerRole, p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", undefined, p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", null, p)).toBeNull()
		expect(projectDmPeerEmail("x@y.z", undefined, CLIENT_VIEW)).toBeNull()
	})

	it("L3: one conversation per desk alias, most recent kept, unread summed", () => {
		const list = [
			{
				id: "c2",
				participantIds: ["client", "qlegal-tech-team"],
				unreadCount: 1,
				lastMessageAt: "2026-11-17T08:00:00.000Z",
			},
			{
				id: "e1",
				participantIds: ["client", "enp_1"],
				unreadCount: 4,
				lastMessageAt: "2026-11-17T07:00:00.000Z",
			},
			{
				id: "c1",
				participantIds: ["qlegal-tech-team", "client"],
				unreadCount: 2,
				lastMessageAt: "2026-11-16T08:00:00.000Z",
			},
			{
				id: "s1",
				participantIds: ["client", "qlegal-sales-desk"],
				unreadCount: 0,
				lastMessageAt: null,
			},
		]
		const grouped = groupConversationsByDeskAlias(list, "client")
		expect(grouped.map(c => c.id)).toEqual(["c2", "e1", "s1"])
		expect(grouped[0]).toMatchObject({ id: "c2", unreadCount: 3 })
		expect(grouped[1]).toMatchObject({ id: "e1", unreadCount: 4 })
	})

	it("L-b: the desk row opens the thread that still has unread messages, never hiding it", () => {
		const list = [
			{
				id: "c2",
				participantIds: ["client", "qlegal-tech-team"],
				unreadCount: 0,
				lastMessageAt: "2026-11-17T08:00:00.000Z",
			},
			{
				id: "e1",
				participantIds: ["client", "enp_1"],
				unreadCount: 0,
				lastMessageAt: "2026-11-17T07:00:00.000Z",
			},
			{
				id: "c1",
				participantIds: ["qlegal-tech-team", "client"],
				unreadCount: 2,
				lastMessageAt: "2026-11-16T08:00:00.000Z",
			},
		]
		const grouped = groupConversationsByDeskAlias(list, "client")
		expect(grouped.map(c => c.id)).toEqual(["c1", "e1"])
		expect(grouped[0]).toMatchObject({ id: "c1", unreadCount: 2 })
		// All read: back to the most recent thread.
		const read = groupConversationsByDeskAlias(
			list.map(c => ({ ...c, unreadCount: 0 })),
			"client"
		)
		expect(read[0]!.id).toBe("c2")
	})
})
