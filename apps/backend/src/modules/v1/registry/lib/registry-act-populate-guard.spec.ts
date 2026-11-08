import {
	MID_SESSION_INCOMPLETE_REASON,
	pickQuicksignProjectForRegistryPopulate,
	registryActNeedsMeetingPopulate,
} from "./registry-act-populate-guard"

const AWAITING = "Awaiting notarization session"

describe("registryActNeedsMeetingPopulate", () => {
	it("needs populate when parties are empty", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "incomplete",
				incompleteReason: AWAITING,
				parties: [],
			})
		).toBe(true)
	})

	it("needs populate when parties are only Pending", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "incomplete",
				incompleteReason: AWAITING,
				parties: [{ name: "Pending", role: "principal" }],
			})
		).toBe(true)
	})

	it("needs populate for mid-session incomplete shells with parties", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "incomplete",
				incompleteReason: MID_SESSION_INCOMPLETE_REASON,
				parties: [{ name: "Ada Principal", role: "Principal" }],
			})
		).toBe(true)
	})

	it("does not need populate when completed with real parties", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "completed",
				incompleteReason: null,
				parties: [
					{ name: "Ada Principal", role: "Principal" },
					{ name: "Notary Public", role: "Notary" },
				],
			})
		).toBe(false)
	})

	it("never refreshes void rows", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "void",
				incompleteReason: null,
				parties: [],
			})
		).toBe(false)
	})

	it("does not keep populating after session ended without notarization", () => {
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "incomplete",
				incompleteReason: "Session ended without notarization",
				parties: [],
			})
		).toBe(false)
		expect(
			registryActNeedsMeetingPopulate({
				completionStatus: "incomplete",
				incompleteReason: "Session ended without notarization",
				parties: [{ name: "Ada Principal", role: "Principal" }],
			})
		).toBe(false)
	})
})

describe("pickQuicksignProjectForRegistryPopulate", () => {
	it("prefers the project that has a DocOnChain UUID", () => {
		const shell = {
			id: "shell",
			doconchainProjectUuid: null,
			signingMode: "live" as string | null,
		}
		const live = {
			id: "live",
			doconchainProjectUuid: "Ztt6GyoXZi2Bn0B",
			signingMode: "live" as string | null,
		}
		expect(pickQuicksignProjectForRegistryPopulate([shell, live])?.id).toBe("live")
		expect(pickQuicksignProjectForRegistryPopulate([live, shell])?.id).toBe("live")
	})

	it("falls back to pre_signed when no UUID exists", () => {
		const live = {
			id: "live",
			doconchainProjectUuid: null,
			signingMode: "live" as string | null,
		}
		const pre = {
			id: "pre",
			doconchainProjectUuid: null,
			signingMode: "pre_signed" as string | null,
		}
		expect(pickQuicksignProjectForRegistryPopulate([live, pre])?.id).toBe("pre")
	})

	it("returns null for an empty list", () => {
		expect(pickQuicksignProjectForRegistryPopulate([])).toBeNull()
	})
})
