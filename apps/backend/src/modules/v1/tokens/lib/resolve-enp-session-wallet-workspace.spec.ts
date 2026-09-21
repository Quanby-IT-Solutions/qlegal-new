import { resolveEnpSessionWalletWorkspace } from "./resolve-enp-session-wallet-workspace"

describe("resolveEnpSessionWalletWorkspace", () => {
	it("uses ENP personal when appointment has a client personal stamp", () => {
		expect(
			resolveEnpSessionWalletWorkspace({
				stampedWorkspaceSubOrgId: "client-personal",
				stampedKind: "personal",
				enpPersonalWorkspaceSubOrgId: "enp-personal",
			})
		).toBe("enp-personal")
	})

	it("uses ENP personal when stamp is null or unknown", () => {
		expect(
			resolveEnpSessionWalletWorkspace({
				stampedWorkspaceSubOrgId: null,
				stampedKind: null,
				enpPersonalWorkspaceSubOrgId: "enp-personal",
			})
		).toBe("enp-personal")
	})

	it("uses firm stamp when appointment is firm-tagged", () => {
		expect(
			resolveEnpSessionWalletWorkspace({
				stampedWorkspaceSubOrgId: "firm-1",
				stampedKind: "firm",
				enpPersonalWorkspaceSubOrgId: "enp-personal",
			})
		).toBe("firm-1")
	})
})
