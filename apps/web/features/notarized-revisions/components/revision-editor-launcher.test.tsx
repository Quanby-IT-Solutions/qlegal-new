import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { RevisionEditorLauncher } from "./revision-editor-launcher"

const createDraft = vi.fn()

// Real `useMutation` (the bug lived in its observer); only the oRPC transport is stubbed.
vi.mock("@/services/orpc/client", () => ({
	orpc: {
		notarizedRevisions: {
			key: () => ["notarizedRevisions"],
			createDraft: {
				mutationOptions: (options: Record<string, unknown>) => ({
					mutationKey: ["notarizedRevisions", "createDraft"],
					mutationFn: (input: { projectId: string }) => createDraft(input),
					...options,
				}),
			},
		},
	},
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }))

vi.mock("./revision-editor", () => ({
	RevisionEditor: ({ revisionId }: { revisionId: string }) => (
		<div data-testid="revision-editor">editor {revisionId}</div>
	),
}))

function renderStrict(projectId = "project-1") {
	const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
	return render(
		<React.StrictMode>
			<QueryClientProvider client={client}>
				<RevisionEditorLauncher projectId={projectId} />
			</QueryClientProvider>
		</React.StrictMode>
	)
}

describe("RevisionEditorLauncher (StrictMode)", () => {
	beforeEach(() => {
		createDraft.mockReset()
	})

	it("mounts the editor once createDraft resolves, with a single request", async () => {
		let resolve: (value: unknown) => void = () => {}
		createDraft.mockReturnValue(new Promise(done => (resolve = done)))
		const { container } = renderStrict()

		expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
		await waitFor(() => expect(createDraft).toHaveBeenCalledTimes(1))
		expect(createDraft).toHaveBeenCalledWith({ projectId: "project-1" })

		// The 200 lands after StrictMode's simulated unmount/remount has already run.
		resolve({ revisionId: "rev-1", projectId: "project-1", status: "draft", draftVersion: 1 })

		expect(await screen.findByTestId("revision-editor")).toHaveTextContent("editor rev-1")
		expect(container.querySelector('[aria-busy="true"]')).toBeNull()
		expect(createDraft).toHaveBeenCalledTimes(1)
	})

	it("shows the error instead of the skeleton when createDraft fails", async () => {
		createDraft.mockRejectedValue(new Error("This document is already being corrected."))
		renderStrict()

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This document is already being corrected."
		)
		expect(screen.queryByTestId("revision-editor")).toBeNull()
		expect(createDraft).toHaveBeenCalledTimes(1)
	})
})
