import {
	isCompletedNotarizationProject,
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


describe("isCompletedNotarizationProject", () => {
	const sealed = {
		signingProvider: "qsign" as const,
		status: "completed",
		notarizedFileObjectId: "file-1",
		sealedAt: new Date("2026-12-01T16:00:00.000Z"),
		completedAt: new Date("2026-12-01T16:00:00.000Z"),
	}

	it("is true for a sealed QSIGN project", () => {
		expect(isCompletedNotarizationProject(sealed)).toBe(true)
	})

	it("is true for a completed DocOnChain project even before End Session", () => {
		expect(
			isCompletedNotarizationProject({
				signingProvider: "doconchain",
				status: "completed",
				notarizedFileObjectId: "file-1",
				sealedAt: null,
				completedAt: new Date("2026-12-01T16:00:00.000Z"),
			})
		).toBe(true)
		expect(
			isCompletedNotarizationProject({
				signingProvider: "doconchain",
				status: "completed",
				notarizedFileObjectId: null,
				sealedAt: null,
				completedAt: new Date("2026-12-01T16:00:00.000Z"),
			})
		).toBe(true)
	})

	it("is false while signing is still in progress", () => {
		expect(
			isCompletedNotarizationProject({
				signingProvider: "doconchain",
				status: "pending_signatures",
				notarizedFileObjectId: null,
				sealedAt: null,
				completedAt: null,
			})
		).toBe(false)
		expect(
			isCompletedNotarizationProject({
				signingProvider: "qsign",
				status: "completed",
				notarizedFileObjectId: null,
				sealedAt: null,
				completedAt: null,
			})
		).toBe(false)
	})
})
