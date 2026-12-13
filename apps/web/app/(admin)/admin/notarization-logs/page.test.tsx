import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { capabilitiesFor } from "@repo/contracts"

import AdminNotarizationLogsPage from "./page"

const state = vi.hoisted(() => ({ role: "super_admin", contentProps: null as unknown }))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(async () => ({
		role: state.role,
		capabilities: capabilitiesFor(state.role),
	})),
}))
vi.mock("@/features/admin/components/admin-notarization-logs-content", () => ({
	AdminNotarizationLogsContent: (props: unknown) => {
		state.contentProps = props
		return <div>notarization logs content</div>
	},
}))

describe("/admin/notarization-logs", () => {
	it("seeds logs filters from ENP performance drill-in params", async () => {
		state.role = "super_admin"
		render(
			await AdminNotarizationLogsPage({
				searchParams: Promise.resolve({
					enpUserId: "user-1",
					enpName: "Atty. Example",
					from: "2026-01-01",
					to: "2026-03-15",
					completionStatus: "completed",
				}),
			})
		)
		expect(screen.getByText("notarization logs content")).toBeInTheDocument()
		expect(state.contentProps).toEqual({
			initialEnpUserId: "user-1",
			initialEnpName: "Atty. Example",
			initialFrom: "2026-01-01",
			initialTo: "2026-03-15",
			initialCompletionStatus: "completed",
			initialPreset: "custom",
		})
	})
})
