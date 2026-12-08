import { describe, expect, it } from "vitest"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { directoryPurposeFor, juanNotaryoCards, toJuanNotaryoCard } from "./juannotaryo-directory"
import { signUpRequestHeaders } from "./juannotaryo-signup"

function entry(overrides: Partial<NotaryDirectoryEntry> = {}): NotaryDirectoryEntry {
	return {
		id: "enp-1",
		firstName: "Ana",
		lastName: "Cruz",
		city: "Quezon City",
		province: "Metro Manila",
		specializations: [],
		legalSpecializations: ["Corporate Law", "Family Law", "Labor Law", "Tax Law"],
		baseFee: 500,
		availableModes: ["remote", "in_person"],
		rating: 4.86,
		reviewCount: 12,
		isOnline: true,
		avatarUrl: null,
		kind: "enp",
		...overrides,
	}
}

describe("toJuanNotaryoCard", () => {
	it("maps a live directory entry without inventing fees or slots", () => {
		const card = toJuanNotaryoCard(entry())
		expect(card).toMatchObject({
			id: "enp-1",
			name: "Atty. Ana Cruz",
			initials: "AC",
			kind: "enp",
			online: true,
			tags: ["Corporate Law", "Family Law", "Labor Law"],
			sessions: "Remote · In-person",
			rating: "4.9 (12)",
			bookPath: "/u/enp-1?action=book",
		})
		expect(JSON.stringify(card)).not.toContain("500")
	})

	it("shows no rating until there are reviews, and treats an unmarked entry as a lawyer", () => {
		const card = toJuanNotaryoCard(entry({ reviewCount: 0, kind: undefined, availableModes: [] }))
		expect(card.rating).toBeNull()
		expect(card.kind).toBe("lawyer")
		expect(card.sessions).toBe("Ask when booking")
	})
})

describe("juanNotaryoCards", () => {
	const entries = [
		entry(),
		entry({ id: "law-1", firstName: "Ben", lastName: "Reyes", kind: "lawyer", isOnline: false, city: "Cebu City", province: "Cebu", availableModes: ["in_person"] }),
	]

	it("lists only commissioned ENPs for notarization, everyone for consultation", () => {
		expect(juanNotaryoCards(entries, "enp", "", "all").map(c => c.id)).toEqual(["enp-1"])
		expect(juanNotaryoCards(entries, "lawyers", "", "all").map(c => c.id)).toEqual(["enp-1", "law-1"])
		expect(directoryPurposeFor("enp")).toBe("notarization")
		expect(directoryPurposeFor("lawyers")).toBe("consultation")
	})

	it("filters by online, remote sessions and a name/city search", () => {
		expect(juanNotaryoCards(entries, "lawyers", "", "online").map(c => c.id)).toEqual(["enp-1"])
		expect(juanNotaryoCards(entries, "lawyers", "", "remote").map(c => c.id)).toEqual(["enp-1"])
		expect(juanNotaryoCards(entries, "lawyers", "cebu", "all").map(c => c.id)).toEqual(["law-1"])
		expect(juanNotaryoCards(entries, "lawyers", "reyes", "all").map(c => c.id)).toEqual(["law-1"])
	})
})

describe("signUpRequestHeaders", () => {
	it("sends nothing extra for a normal sign-up", () => {
		expect(signUpRequestHeaders(undefined, undefined)).toBeUndefined()
	})
	it("adds the JuanNotario channel next to a partner referral", () => {
		expect(
			signUpRequestHeaders({ headers: { "x-qlegal-signup-source": "partner:abc" } }, "juannotaryo")
		).toEqual({
			headers: {
				"x-qlegal-signup-source": "partner:abc",
				"x-qlegal-signup-channel": "juannotaryo",
			},
		})
	})
})
