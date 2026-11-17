import {
	buildDmViewerProjection,
	projectDmMessage,
	projectDmPeerEmail,
	projectDmSenderName,
	projectDmUserId,
	QLEGAL_TEAM_PEER_ID,
} from "./staff-projection"

const roles = new Map<string, "none" | "super_admin" | "admin" | "sales">([
	["client", "none"],
	["sa", "super_admin"],
	["ena", "admin"],
	["sales", "sales"],
])

describe("staff projection (T-009 Fix A)", () => {
	it("gives a non-staff viewer the team id for super admins only", () => {
		const p = buildDmViewerProjection("client", roles)
		expect(projectDmUserId("sa", p)).toBe(QLEGAL_TEAM_PEER_ID)
		expect(projectDmUserId("client", p)).toBe("client")
		expect(projectDmUserId("ena", p)).toBe("ena")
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
})
