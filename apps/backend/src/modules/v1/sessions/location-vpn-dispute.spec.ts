import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { LocationVerificationService } from "./location-verification.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn() },
}))
jest.mock("./lib/google-maps-geocode", () => ({ getCountryFromCoordinates: jest.fn() }))
jest.mock("./lib/ip-api-client", () => ({ checkIpApi: jest.fn() }))
jest.mock("./lib/proxycheck-client", () => ({ checkVpnStatus: jest.fn() }))
jest.mock("@/config/env.config", () => ({
	env: {
		SESSION_GPS_MAX_ACCURACY_M: 200,
		SESSION_REQUIRE_COUNTRY: "PH",
		SESSION_VPN_DETECTION_ENABLED: "true",
		SESSION_LOCATION_TOKEN_TTL_MIN: 5,
		NODE_ENV: "test",
	},
}))

const APPOINTMENT_ID = "11111111-1111-1111-1111-111111111111"
const USER_ID = "enp-user-1"

const ctx: QlegalSessionContext = {
	userId: USER_ID,
	role: "enp",
	subOrgIds: ["sub-1"],
} as unknown as QlegalSessionContext

/** The real shape of a Smart Broadband block: carrier NAT, hosting-labelled. */
const BLOCK_PAYLOAD = {
	appointmentId: APPOINTMENT_ID,
	allowed: false,
	reason: "vpn_detected",
	errorCode: null,
	countryCode: "PH",
	clientIp: "175.176.30.40",
	requestId: "req-abc",
	vpnDetails: null,
	ipApiDetails: {
		checked: true,
		isProxy: false,
		isHosting: true,
		countryCode: "PH",
		isp: "Smart Broadband, Inc.",
	},
}

describe("LocationVerificationService.disputeVpnBlock", () => {
	let service: LocationVerificationService
	let insertValues: jest.Mock
	let insertedInto: string[]

	function mockSelects(auditRows: unknown[]) {
		let call = 0
		;(db.select as jest.Mock).mockImplementation(() => {
			call += 1
			// 1st: assertAppointmentAccess, 2nd: the audit lookup, 3rd: the user account.
			if (call === 1) {
				return {
					from: () => ({
						where: () => ({
							limit: async () => [{ enpUserId: USER_ID, clientUserId: "client-1", kind: "ren" }],
						}),
					}),
				}
			}
			if (call === 2) {
				return {
					from: () => ({
						where: () => ({ orderBy: () => ({ limit: async () => auditRows }) }),
					}),
				}
			}
			return {
				from: () => ({
					where: () => ({
						limit: async () => [{ name: "Juan Dela Cruz", email: "juan@example.com" }],
					}),
				}),
			}
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		service = new LocationVerificationService()
		insertedInto = []
		insertValues = jest.fn().mockImplementation(() => ({
			returning: async () => [{ id: 4242 }],
		}))
		;(db.insert as jest.Mock).mockImplementation((table: unknown) => {
			insertedInto.push(String((table as { _?: { name?: string } })?._?.name ?? "unknown"))
			return { values: insertValues }
		})
	})

	it("records the dispute and opens a high-priority technical ticket", async () => {
		mockSelects([
			{
				payload: BLOCK_PAYLOAD,
				targetId: APPOINTMENT_ID,
				occurredAt: new Date("2026-10-23T12:00:00Z"),
			},
		])

		const result = await service.disputeVpnBlock(ctx, {
			appointmentId: APPOINTMENT_ID,
			note: "I am on Smart mobile data, no VPN",
		})

		expect(result).toMatchObject({ recorded: true, ticketId: 4242, requestId: "req-abc" })

		const ticket = insertValues.mock.calls[0]![0] as Record<string, string>
		expect(ticket.category).toBe("technical")
		expect(ticket.priority).toBe("high")
		expect(ticket.authorId).toBe(USER_ID)
		expect(ticket.email).toBe("juan@example.com")
	})

	it("carries the provider evidence into the ticket so support can act on it", async () => {
		mockSelects([
			{
				payload: BLOCK_PAYLOAD,
				targetId: APPOINTMENT_ID,
				occurredAt: new Date("2026-10-23T12:00:00Z"),
			},
		])

		await service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })

		const concern = (insertValues.mock.calls[0]![0] as Record<string, string>).concern
		expect(concern).toContain("175.176.30.40")
		expect(concern).toContain("Smart Broadband, Inc.")
		expect(concern).toContain("hosting=true")
		expect(concern).toContain(APPOINTMENT_ID)
		expect(concern).toContain("(none provided)")
	})

	it("writes an audit event linked to the disputed verification", async () => {
		mockSelects([
			{
				payload: BLOCK_PAYLOAD,
				targetId: APPOINTMENT_ID,
				occurredAt: new Date("2026-10-23T12:00:00Z"),
			},
		])

		await service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID, note: "no vpn" })

		const audit = insertValues.mock.calls[1]![0] as {
			eventType: string
			payload: Record<string, unknown>
		}
		expect(audit.eventType).toBe("session_location_vpn_disputed")
		expect(audit.payload).toMatchObject({
			disputedRequestId: "req-abc",
			ticketId: 4242,
			note: "no vpn",
			blockedReason: "vpn_detected",
			clientIp: "175.176.30.40",
		})
	})

	it("rejects a dispute when no recent block exists", async () => {
		mockSelects([])

		await expect(service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })).rejects.toThrow(
			"No recent VPN block found for this appointment."
		)
	})

	it("finds a pre-GPS warning row that is not stored as vpn_detected", async () => {
		mockSelects([
			{
				payload: {
					appointmentId: APPOINTMENT_ID,
					allowed: false,
					reason: "vpn_warning",
					stage: "check_vpn",
					decision: "warn",
					reputationFlagged: true,
					gateMode: "gps_first",
					clientIp: "175.176.30.40",
					requestId: "quick-1",
					vpnDetails: {
						proxy: "yes",
						type: "Wireless",
						organisation: "Cloudflare WARP",
						isocode: "SG",
					},
					ipApiDetails: {
						checked: true,
						isProxy: true,
						isHosting: false,
						countryCode: "SG",
						isp: "Cloudflare",
					},
				},
				targetId: APPOINTMENT_ID,
				occurredAt: new Date("2026-11-13T12:00:00Z"),
			},
		])

		const result = await service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })

		expect(result.recorded).toBe(true)
		expect(result.requestId).toBe("quick-1")
		const concern = (insertValues.mock.calls[0]![0] as Record<string, string>).concern
		expect(concern).toContain("Cloudflare WARP")
		expect(concern).toContain("gps_first")
	})

	it("ignores a clean quick check when looking for a flagged row", async () => {
		mockSelects([
			{
				payload: {
					appointmentId: APPOINTMENT_ID,
					allowed: false,
					reason: "vpn_check_clean",
					stage: "check_vpn",
					decision: "allow",
					reputationFlagged: false,
				},
				targetId: APPOINTMENT_ID,
				occurredAt: new Date(),
			},
		])

		await expect(service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })).rejects.toThrow(
			"No recent VPN block found"
		)
	})

	it("ignores an allowed verification when looking for the block", async () => {
		mockSelects([
			{
				payload: { ...BLOCK_PAYLOAD, allowed: true, reason: "in_philippines" },
				targetId: APPOINTMENT_ID,
				occurredAt: new Date(),
			},
		])

		await expect(service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })).rejects.toThrow(
			"No recent VPN block found"
		)
	})

	it("ignores a block belonging to a different appointment", async () => {
		mockSelects([
			{
				payload: { ...BLOCK_PAYLOAD, appointmentId: "99999999-9999-9999-9999-999999999999" },
				targetId: "99999999-9999-9999-9999-999999999999",
				occurredAt: new Date(),
			},
		])

		await expect(service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })).rejects.toThrow(
			"No recent VPN block found"
		)
	})

	it("requires authentication", async () => {
		await expect(service.disputeVpnBlock(null, { appointmentId: APPOINTMENT_ID })).rejects.toThrow(
			"Authentication required"
		)
	})

	// The dispute is the user's only escape from a hard block, so a failure to open
	// the ticket must not lose the record of it.
	it("still records the dispute when the ticket insert fails", async () => {
		mockSelects([{ payload: BLOCK_PAYLOAD, targetId: APPOINTMENT_ID, occurredAt: new Date() }])
		insertValues.mockImplementationOnce(() => ({
			returning: async () => {
				throw new Error("tickets table unavailable")
			},
		}))

		const result = await service.disputeVpnBlock(ctx, { appointmentId: APPOINTMENT_ID })

		expect(result.recorded).toBe(true)
		expect(result.ticketId).toBeNull()
		const audit = insertValues.mock.calls[1]![0] as { eventType: string }
		expect(audit.eventType).toBe("session_location_vpn_disputed")
	})
})
