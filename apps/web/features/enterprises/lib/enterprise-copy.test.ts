import { describe, expect, it } from "vitest"

import type { Enterprise, EnterpriseClient, EnterpriseLinkImpact } from "@repo/contracts"

import {
	bookingsDescription,
	bookingStatusLabel,
	changeParentOptions,
	clientDateLabel,
	clientsSummary,
	formatManilaDateTime,
	humanizeCode,
	linkImpactSentence,
	unlinkWarning,
} from "./enterprise-copy"

function ent(id: string, path: string, extra: Partial<Enterprise> = {}): Enterprise {
	const parts = path.split("/").filter(Boolean)
	return {
		id,
		parentId: parts.length > 1 ? parts[parts.length - 2]! : null,
		path,
		depth: parts.length - 1,
		name: id,
		address: null,
		tag: null,
		status: "active",
		adminUserId: null,
		adminName: null,
		adminEmail: null,
		adminInvitePending: false,
		directEnpCount: 0,
		childCount: 0,
		vaultLinked: false,
		createdAt: "2026-11-01T00:00:00.000Z",
		...extra,
	}
}

const impact: EnterpriseLinkImpact = {
	childId: "c",
	childName: "Cruz & Associates",
	parentId: "p",
	parentName: "Northwind Holdings",
	currentParentId: null,
	currentParentName: null,
	clientCount: 14,
	notaryCount: 5,
	inFlight: { appointments: 0, reviews: 0 },
	allowed: true,
	reason: null,
}

describe("enterprise copy (T-014)", () => {
	it("formats dates in Asia/Manila", () => {
		expect(formatManilaDateTime("2026-11-24T03:20:00.000Z")).toBe("24 Nov 2026, 11:20 AM")
		expect(formatManilaDateTime(null)).toBe("—")
	})

	it("writes the impact sentence for link and unlink", () => {
		expect(linkImpactSentence(impact)).toBe(
			"14 clients of Northwind Holdings will be able to choose 5 notaries from Cruz & Associates."
		)
		expect(
			linkImpactSentence({
				...impact,
				parentId: null,
				parentName: null,
				currentParentName: "Northwind Holdings",
				clientCount: 1,
				notaryCount: 1,
			})
		).toBe(
			"Cruz & Associates will leave Northwind Holdings. 1 client of Northwind Holdings will no longer see 1 notary from Cruz & Associates for new requests."
		)
		expect(unlinkWarning(3)).toBe(
			"These 3 jobs can finish. New bookings, uploads and directory listings stop as soon as you unlink."
		)
		expect(unlinkWarning(1)).toBe(
			"This 1 job can finish. New bookings, uploads and directory listings stop as soon as you unlink."
		)
		expect(unlinkWarning(2)).toBe(
			"These 2 jobs can finish. New bookings, uploads and directory listings stop as soon as you unlink."
		)
	})

	it("hides self, descendants, inactive and too-deep parents", () => {
		const list = [
			ent("a", "/a"),
			ent("b", "/a/b"),
			ent("c", "/a/b/c"),
			ent("d", "/d"),
			ent("e", "/d/e"),
			ent("s", "/s", { status: "suspended" }),
		]
		expect(changeParentOptions(list, list[3]!).map(e => e.id)).toEqual(["a"])
		expect(changeParentOptions(list, list[0]!).map(e => e.id)).toEqual([])
		expect(changeParentOptions(list, list[4]!).map(e => e.id)).toEqual(["a", "b"])
	})

	it("labels client dates and summary", () => {
		const row = (status: EnterpriseClient["status"]): EnterpriseClient => ({
			id: status,
			enterpriseId: "a",
			email: `${status}@x.test`,
			name: null,
			status,
			userId: null,
			invitedByName: null,
			createdAt: "2026-11-24T03:20:00.000Z",
			acceptedAt: null,
			expiresAt: "2026-11-18T03:20:00.000Z",
			revokedAt: "2026-11-20T06:05:00.000Z",
		})
		expect(clientDateLabel(row("expired"))).toBe("Expired 18 Nov 2026")
		expect(clientDateLabel(row("revoked"))).toBe("Revoked 20 Nov 2026, 2:05 PM")
		expect(clientsSummary([row("joined"), row("pending"), row("expired")])).toBe(
			"1 joined · 1 pending · 1 expired"
		)
	})
})

describe("bookings copy", () => {
	it("labels statuses and codes", () => {
		expect(bookingStatusLabel("in_session")).toBe("In session")
		expect(bookingStatusLabel("completed")).toBe("Ended")
		expect(bookingStatusLabel("no_show")).toBe("No show")
		expect(humanizeCode(null)).toBe("—")
	})

	it("uses the department description only with a parent", () => {
		expect(bookingsDescription(true, "Northwind Holdings")).toContain(
			"clients of Northwind Holdings. You see booking details only"
		)
		expect(bookingsDescription(false, null)).not.toContain("client list")
	})
})
