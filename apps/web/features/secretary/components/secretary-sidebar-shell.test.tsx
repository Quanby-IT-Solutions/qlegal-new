import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SecretarySidebarShell } from "./secretary-sidebar-shell"

vi.mock("next/navigation", () => ({
	usePathname: () => "/secretary",
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useConversationsQuery: () => ({ data: [] }),
}))

vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: () => null,
}))

vi.mock("./secretary-realtime-notifier", () => ({
	SecretaryRealtimeNotifier: () => null,
}))

describe("SecretarySidebarShell", () => {
	it("provides a shared daily overview header with the navigation toggle", () => {
		render(
			<SecretarySidebarShell user={{ name: "Local secretary", email: "secretary@example.com" }}>
				<p>Overview content</p>
			</SecretarySidebarShell>
		)

		expect(screen.getByRole("heading", { name: "Daily overview" })).toBeInTheDocument()
		expect(screen.getByText("Assigned ENP activity and pending work.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Toggle Sidebar" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /new request/i })).not.toBeInTheDocument()
	})
})
