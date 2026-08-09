import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"

const extractDocxTextMock = vi.fn()
const createPreparedDocxFileMock = vi.fn()

vi.mock("@/features/legal-templates/lib/docx-placeholder-editor", () => ({
	createPreparedDocxFile: (...args: unknown[]) => createPreparedDocxFileMock(...args),
	detectPlaceholderKeys: (text: string) => {
		const keys = [...text.matchAll(/{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g)].map(match => match[1])
		return [...new Set(keys.filter((key): key is string => Boolean(key)))]
	},
	extractDocxText: (...args: unknown[]) => extractDocxTextMock(...args),
	isValidPlaceholderKey: (key: string) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(key.trim()),
	placeholderToken: (key: string) => `{{${key.trim()}}}`,
}))

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

describe("DocxPlaceholderPrepDialog", () => {
	const sourceFile = new File(["source"], "agreement.docx", { type: DOCX_CONTENT_TYPE })

	beforeEach(() => {
		extractDocxTextMock.mockReset()
		createPreparedDocxFileMock.mockReset()
		extractDocxTextMock.mockResolvedValue("Client:")
		createPreparedDocxFileMock.mockResolvedValue(
			new File(["prepared {{client_name}}"], "prepared.docx", { type: DOCX_CONTENT_TYPE })
		)
	})

	it(
		"inserts a placeholder, shows it as detected, and prepares the DOCX",
		async () => {
			const user = userEvent.setup()
			const onPrepared = vi.fn()

			render(
				<DocxPlaceholderPrepDialog
					open
					file={sourceFile}
					onPrepared={onPrepared}
					onCancel={vi.fn()}
				/>
			)

			const textarea = (await screen.findByRole("textbox", {
				name: /document text/i,
			})) as HTMLTextAreaElement
			const keyInput = screen.getByRole("textbox", { name: /placeholder key/i })

			await user.type(keyInput, "client_name")
			await user.click(screen.getByRole("button", { name: /insert placeholder/i }))

			expect(textarea).toHaveValue("Client:\n{{client_name}}")
			expect(screen.getByText("{{client_name}}", { selector: "li" })).toBeInTheDocument()

			await user.click(screen.getByRole("button", { name: /use prepared docx/i }))

			await waitFor(() => expect(onPrepared).toHaveBeenCalledWith(expect.any(File)))
			expect(createPreparedDocxFileMock).toHaveBeenCalledWith({
				sourceFile,
				text: "Client:\n{{client_name}}",
			})
		},
		15_000
	)

	it(
		"shows a side-by-side live preview with highlighted placeholders",
		async () => {
			const user = userEvent.setup()

			render(
				<DocxPlaceholderPrepDialog open file={sourceFile} onPrepared={vi.fn()} onCancel={vi.fn()} />
			)

			const textarea = (await screen.findByRole("textbox", {
				name: /document text/i,
			})) as HTMLTextAreaElement
			const keyInput = screen.getByRole("textbox", { name: /placeholder key/i })

			expect(screen.getByRole("heading", { name: /live preview/i })).toBeInTheDocument()
			expect(screen.getByLabelText(/document preview/i)).toHaveTextContent("Client:")

			await user.type(keyInput, "client_name")
			await user.click(screen.getByRole("button", { name: /insert placeholder/i }))

			expect(textarea).toHaveValue("Client:\n{{client_name}}")
			expect(
				screen.getByText("{{client_name}}", { selector: "[data-placeholder-token]" })
			).toBeInTheDocument()
			expect(screen.getByLabelText(/document preview/i)).toHaveTextContent("Client:")
		},
		15_000
	)

	it("inserts at the last textarea selection after focus moves to the key input", async () => {
		const user = userEvent.setup()

		render(
			<DocxPlaceholderPrepDialog open file={sourceFile} onPrepared={vi.fn()} onCancel={vi.fn()} />
		)

		const textarea = (await screen.findByRole("textbox", {
			name: /document text/i,
		})) as HTMLTextAreaElement
		const keyInput = screen.getByRole("textbox", { name: /placeholder key/i })

		textarea.focus()
		textarea.setSelectionRange(0, 3)
		fireEvent.select(textarea)
		await user.type(keyInput, "client_name")
		await user.click(screen.getByRole("button", { name: /insert placeholder/i }))

		expect(textarea).toHaveValue("{{client_name}}ent:")
	})

	it("alerts and does not prepare when no placeholder has been detected", async () => {
		const user = userEvent.setup()
		const onPrepared = vi.fn()
		const alertMock = vi.fn()
		vi.stubGlobal("alert", alertMock)

		render(
			<DocxPlaceholderPrepDialog
				open
				file={sourceFile}
				onPrepared={onPrepared}
				onCancel={vi.fn()}
			/>
		)

		await screen.findByRole("textbox", { name: /document text/i })
		await user.click(screen.getByRole("button", { name: /use prepared docx/i }))

		expect(alertMock).toHaveBeenCalledWith(expect.stringContaining("placeholder"))
		expect(onPrepared).not.toHaveBeenCalled()
		expect(createPreparedDocxFileMock).not.toHaveBeenCalled()

		vi.unstubAllGlobals()
	})
})
