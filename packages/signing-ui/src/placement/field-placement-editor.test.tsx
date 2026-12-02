import { useEffect } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SigningUiDataSource } from "../types.js"
import { UNSAVABLE_FIELD_TYPES_NOTICE } from "./field-model.js"
import { FieldPlacementEditor } from "./field-placement-editor.js"

vi.mock("@repo/signing-ui/pdf", () => ({
	Document: ({
		children,
		onLoadSuccess,
	}: {
		children?: React.ReactNode
		onLoadSuccess?: (info: { numPages: number }) => void
	}) => {
		useEffect(() => {
			onLoadSuccess?.({ numPages: 1 })
		}, [onLoadSuccess])
		return <div data-testid="pdf-document">{children}</div>
	},
	Page: ({
		onLoadSuccess,
	}: {
		onLoadSuccess?: (page: {
			originalWidth: number
			originalHeight: number
			width: number
			height: number
		}) => void
	}) => {
		useEffect(() => {
			onLoadSuccess?.({ originalWidth: 612, originalHeight: 792, width: 612, height: 792 })
		}, [onLoadSuccess])
		return <div data-testid="pdf-page" />
	},
}))

const recipient = {
	id: "role-1",
	email: "elena@example.com",
	name: "Elena",
	role: "SIGNER" as const,
	color: "#3B82F6",
	userId: "user-1",
}

function source(): SigningUiDataSource & { saveFields: ReturnType<typeof vi.fn> } {
	return {
		loadDocument: vi.fn(async () => ({ url: "https://files.test/doc.pdf" })),
		listFields: vi.fn(async () => []),
		saveField: vi.fn(async () => {}),
		saveFields: vi.fn(async () => {}),
		signField: vi.fn(async () => {}),
		submit: vi.fn(async () => {}),
		listLayouts: vi.fn(async () => [
			{
				id: "layout-1",
				name: "Affidavit",
				layout: {
					roles: [{ index: 0, label: "Principal" }],
					fields: [
						{
							type: "SIGNATURE",
							label: "Sign",
							required: true,
							options: [],
							roleIndex: 0,
							pageNumber: 1,
							x: 72,
							y: 140,
							width: 160,
							height: 48,
						},
					],
					sourcePage: { width: 612, height: 792 },
				},
			},
		]),
	}
}

async function openToolsIfNeeded(user: ReturnType<typeof userEvent.setup>) {
	const openSheet = screen.queryByRole("button", { name: "Open tools sheet" })
	if (openSheet) await user.click(openSheet)
}

describe("FieldPlacementEditor", () => {
	it("starts without a highlighted field type when the host requests it", async () => {
		const user = userEvent.setup()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				dataSource={source()}
				initialFieldType={null}
			/>
		)
		const signature = screen.getByRole("button", { name: /^signature$/i })
		expect(signature.className).not.toContain("border-2")
		await user.click(signature)
		expect(signature.className).toContain("border-2")
	})

	it("requires a fresh field choice for each of multiple recipients", async () => {
		const user = userEvent.setup()
		const dataSource = source()
		const recipients = [
			recipient,
			...[2, 3, 4].map(index => ({
				...recipient,
				id: `role-${index}`,
				name: `Signer ${index}`,
				email: `signer${index}@example.com`,
				userId: `user-${index}`,
			})),
		]
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={recipients}
				dataSource={dataSource}
				initialFieldType={null}
			/>
		)
		for (const next of recipients.slice(1)) {
			await user.click(screen.getByRole("button", { name: /^signature$/i }))
			expect(screen.getByRole("button", { name: /^signature$/i }).className).toContain("border-2")
			await user.click(screen.getByRole("button", { name: new RegExp(next.name) }))
			expect(screen.getByRole("button", { name: /^signature$/i }).className).not.toContain(
				"border-2"
			)
			// Switching also disarms placement: tapping the document cannot create
			// a signature for a newly selected signer until a tool is picked.
			await user.click(screen.getByTestId("pdf-page"))
			expect(dataSource.saveFields).not.toHaveBeenCalled()
		}
		await user.click(screen.getByRole("button", { name: /^signature$/i }))
		await user.click(screen.getByTestId("pdf-page"))
		await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalledTimes(1))
		expect(dataSource.saveFields.mock.calls[0]![1]).toEqual([
			expect.objectContaining({ type: "SIGNATURE", recipientId: "role-4" }),
		])
	})

	it("preserves a standalone host's default highlighted tool when switching recipients", async () => {
		const user = userEvent.setup()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient, { ...recipient, id: "role-2", name: "Mateo" }]}
				dataSource={source()}
			/>
		)
		await user.click(screen.getByRole("button", { name: /Mateo/ }))
		expect(screen.getByRole("button", { name: /^signature$/i }).className).toContain("border-2")
	})

	it("clears the tool when switching recipients in the mobile sheet", async () => {
		Object.defineProperty(window, "innerWidth", { value: 600, writable: true, configurable: true })
		const user = userEvent.setup()
		const dataSource = source()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient, { ...recipient, id: "role-2", name: "Mateo" }]}
				dataSource={dataSource}
				initialFieldType={null}
			/>
		)
		// jsdom omits pointer capture, which the mobile sheet's grab handle uses.
		screen.getByRole("button", { name: "Open tools sheet" }).setPointerCapture = vi.fn()
		await user.click(screen.getByRole("button", { name: "Open tools sheet" }))
		await user.click(screen.getByRole("button", { name: /^signature$/i }))
		await user.click(screen.getByRole("button", { name: "Open tools sheet" }))
		await user.click(screen.getByText("Mateo").closest('[data-testid="recipient-row"]')!)
		expect(screen.getByRole("button", { name: /^signature$/i })).toHaveAttribute(
			"aria-pressed",
			"false"
		)
		await user.click(screen.getByRole("button", { name: "Done" }))
		await user.click(screen.getByTestId("pdf-page"))
		expect(dataSource.saveFields).not.toHaveBeenCalled()
	})

	it("disables completion and explains the missing signatures until the host enables it", async () => {
		const user = userEvent.setup()
		const onDone = vi.fn()
		const dataSource = source()
		const props = {
			documentId: "doc-1",
			documentUrl: "https://files.test/doc.pdf",
			recipients: [recipient],
			dataSource,
			onDone,
			doneLabel: "Complete plotting",
		}
		const reason = "Finish plotting signatures for the ENP and all clients."
		const { rerender } = render(
			<FieldPlacementEditor {...props} doneDisabled doneDisabledReason={reason} />
		)
		const complete = screen.getByRole("button", { name: "Complete plotting" })
		expect(complete).toBeDisabled()
		await user.hover(complete.parentElement!)
		expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(reason)
		await user.click(complete)
		expect(onDone).not.toHaveBeenCalled()
		rerender(<FieldPlacementEditor {...props} doneDisabled={false} />)
		await user.click(screen.getByRole("button", { name: "Complete plotting" }))
		await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
	})

	beforeEach(() => {
		Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true })
		window.matchMedia = vi.fn().mockImplementation((query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}))
	})

	it("persists a placed field only through saveFields", async () => {
		const user = userEvent.setup()
		const dataSource = source()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[]}
				dataSource={dataSource}
			/>
		)

		await user.click(screen.getByRole("button", { name: /^date$/i }))
		await user.click(screen.getByTestId("pdf-page"))

		await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalledTimes(1))
		const saved = dataSource.saveFields.mock.calls[0]![1] as Array<{
			type: string
			recipientId?: string
		}>
		expect(saved).toHaveLength(1)
		expect(saved[0]).toMatchObject({ type: "DATE", recipientId: "role-1" })
	})

	it("keeps a field whose recipient is no longer in the list when Add signer replaces it", async () => {
		const user = userEvent.setup()
		const dataSource = source()
		const placed = {
			id: "f-kept",
			type: "SIGNATURE" as const,
			label: "Signature",
			required: true,
			options: [] as string[],
			position: { x: 72, y: 140, pageNumber: 1 },
			size: { width: 160, height: 48 },
			recipientId: "role-1",
		}
		const added = { ...recipient, id: "role-2", name: "Mateo", email: "mateo@example.com" }
		const { rerender } = render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[placed]}
				dataSource={dataSource}
			/>
		)
		rerender(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[added]}
				existingFields={[placed]}
				dataSource={dataSource}
			/>
		)
		await user.click(screen.getByRole("button", { name: /mateo/i }))
		await user.click(screen.getByRole("button", { name: /^date$/i }))
		await user.click(screen.getByTestId("pdf-page"))
		await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalled())
		const saved = dataSource.saveFields.mock.calls.at(-1)![1] as Array<{
			id: string
			recipientId?: string
		}>
		expect(saved.some(field => field.id === "f-kept" && field.recipientId === "role-1")).toBe(true)
	})

	it("shows a saved layout in Apply without remounting, then drops it when deleted", async () => {
		const user = userEvent.setup()
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
			x: 0,
			y: 0,
			top: 0,
			left: 0,
			bottom: 800,
			right: 600,
			width: 600,
			height: 800,
			toJSON() {},
		})
		let rows: Awaited<ReturnType<NonNullable<SigningUiDataSource["listLayouts"]>>> = []
		const dataSource = source()
		dataSource.listLayouts = vi.fn(async () => rows)
		dataSource.saveLayout = vi.fn(async input => {
			rows = [
				{
					id: "layout-new",
					name: input.name,
					layout: {
						roles: [{ index: 0, label: "Elena" }],
						fields: [],
						sourcePage: input.pageSize,
					},
				},
			]
		})
		dataSource.deleteLayout = vi.fn(async () => {
			rows = []
		})
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[
					{
						id: "f1",
						type: "SIGNATURE",
						label: "Signature",
						required: true,
						options: [],
						position: { x: 10, y: 10, pageNumber: 1 },
						size: { width: 120, height: 40 },
						recipientId: "role-1",
					},
				]}
				dataSource={dataSource}
			/>
		)
		await user.click(screen.getByRole("button", { name: /layouts/i }))
		await user.click(screen.getByRole("button", { name: /save this layout/i }))
		await user.type(screen.getByLabelText(/layout name/i), "Affidavit")
		await user.click(screen.getByRole("button", { name: /^save layout$/i }))
		await waitFor(() => expect(dataSource.saveLayout).toHaveBeenCalled())
		await user.click(screen.getByRole("button", { name: /apply a layout/i }))
		expect(await screen.findByText("Affidavit")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /delete affidavit/i }))
		await waitFor(() => expect(dataSource.deleteLayout).toHaveBeenCalledWith("layout-new"))
		await waitFor(() => expect(screen.queryByText("Affidavit")).not.toBeInTheDocument())
		expect(screen.getByRole("dialog", { name: /apply a saved layout/i })).toBeInTheDocument()
	})

	it("does not fetch, beacon, or write storage outside the data source", async () => {
		const user = userEvent.setup()
		const fetchSpy = vi.spyOn(globalThis, "fetch")
		const xhrSpy = vi.spyOn(XMLHttpRequest.prototype, "open")
		const beacon = vi.fn(() => true)
		Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: beacon })
		const storageSpy = vi.spyOn(Storage.prototype, "setItem")
		const dataSource = source()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[]}
				dataSource={dataSource}
			/>
		)
		await user.click(screen.getByRole("button", { name: /^date$/i }))
		await user.click(screen.getByTestId("pdf-page"))
		await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalled())
		expect(fetchSpy).not.toHaveBeenCalled()
		expect(xhrSpy).not.toHaveBeenCalled()
		expect(beacon).not.toHaveBeenCalled()
		expect(storageSpy).not.toHaveBeenCalled()
		fetchSpy.mockRestore()
		xhrSpy.mockRestore()
		storageSpy.mockRestore()
	})

	it("offers only savable field types in the picker", async () => {
		const user = userEvent.setup()
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				dataSource={source()}
				initialFieldType={null}
			/>
		)
		await openToolsIfNeeded(user)
		for (const name of [
			/^signature$/i,
			/^initial$/i,
			/^name$/i,
			/^date$/i,
			/^text$/i,
			/^email$/i,
		]) {
			expect(screen.getByRole("button", { name })).toBeInTheDocument()
		}
		expect(screen.queryByRole("button", { name: /^checkbox$/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /^radio$/i })).not.toBeInTheDocument()
	})

	it("renders leftover Radio and Checkbox fields without deleting them, and leaves them off the save payload", async () => {
		const user = userEvent.setup()
		const dataSource = source()
		const leftover = {
			id: "f-box",
			type: "CHECKBOX" as const,
			label: "Checkbox 1",
			required: false,
			options: [] as string[],
			position: { x: 40, y: 40, pageNumber: 1 },
			size: { width: 20, height: 20 },
			recipientId: "role-1",
		}
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[leftover]}
				dataSource={dataSource}
				initialFieldType={null}
			/>
		)

		expect(screen.getByTestId("field-label-f-box")).toHaveTextContent("CHECKBOX")
		expect(screen.getByTestId("unsavable-fields-notice")).toHaveTextContent(
			UNSAVABLE_FIELD_TYPES_NOTICE
		)
		await openToolsIfNeeded(user)
		await user.click(screen.getByRole("button", { name: /^fields \(/i }))
		expect(screen.getByText("Elena — Checkbox")).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: /delete elena — checkbox/i }).length
		).toBeGreaterThan(0)
		expect(dataSource.saveFields).not.toHaveBeenCalled()

		await user.click(screen.getByRole("button", { name: /^date$/i }))
		await user.click(screen.getByTestId("pdf-page"))
		await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalled())
		const saved = dataSource.saveFields.mock.calls.at(-1)![1] as Array<{ id: string; type: string }>
		expect(saved.some(field => field.type === "DATE")).toBe(true)
		expect(saved.some(field => field.id === "f-box" || field.type === "CHECKBOX")).toBe(false)
		expect(screen.getByTestId("field-label-f-box")).toBeInTheDocument()
		expect(screen.getByTestId("unsavable-fields-notice")).toBeInTheDocument()
	})

	it("skips Radio and Checkbox fields when applying a layout, without changing the saved layout", async () => {
		const user = userEvent.setup()
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
			x: 0,
			y: 0,
			top: 0,
			left: 0,
			bottom: 800,
			right: 600,
			width: 600,
			height: 800,
			toJSON() {},
		})
		const success = vi.spyOn(toast, "success")
		const layoutFields = [
			{
				type: "SIGNATURE",
				label: "Sign",
				required: true,
				options: [] as string[],
				roleIndex: 0,
				pageNumber: 1,
				x: 72,
				y: 140,
				width: 160,
				height: 48,
			},
			{
				type: "CHECKBOX",
				label: "Agree",
				required: false,
				options: [] as string[],
				roleIndex: 0,
				pageNumber: 1,
				x: 72,
				y: 220,
				width: 20,
				height: 20,
			},
			{
				type: "RADIO",
				label: "Choice",
				required: false,
				options: [] as string[],
				roleIndex: 0,
				pageNumber: 1,
				x: 120,
				y: 220,
				width: 20,
				height: 20,
			},
		]
		const dataSource = source()
		dataSource.saveLayout = vi.fn(async () => {})
		dataSource.listLayouts = vi.fn(async () => [
			{
				id: "layout-legacy",
				name: "Old affidavit",
				layout: {
					roles: [{ index: 0, label: "Principal" }],
					fields: layoutFields,
					sourcePage: { width: 612, height: 792 },
				},
			},
		])
		render(
			<FieldPlacementEditor
				documentId="doc-1"
				documentUrl="https://files.test/doc.pdf"
				recipients={[recipient]}
				existingFields={[]}
				dataSource={dataSource}
				initialFieldType={null}
			/>
		)
		await openToolsIfNeeded(user)
		await user.click(screen.getByRole("button", { name: /layouts/i }))
		await user.click(screen.getByRole("button", { name: /apply a layout/i }))
		await user.click(screen.getByRole("button", { name: /^apply layout$/i }))

		await waitFor(() =>
			expect(success).toHaveBeenCalledWith(
				"Placed 1 field",
				expect.objectContaining({
					description: expect.stringContaining("The saved layout was not changed."),
				})
			)
		)
		expect(screen.getByTestId(/field-label-/)).toHaveTextContent("SIGNATURE")
		expect(screen.queryByText("CHECKBOX")).not.toBeInTheDocument()
		expect(screen.queryByText("RADIO")).not.toBeInTheDocument()
		expect(screen.queryByTestId("unsavable-fields-notice")).not.toBeInTheDocument()
		expect(dataSource.listLayouts).toHaveBeenCalled()
		const listed = await dataSource.listLayouts!()
		expect(listed[0]?.layout.fields.map(field => field.type)).toEqual([
			"SIGNATURE",
			"CHECKBOX",
			"RADIO",
		])
		expect(layoutFields.map(field => field.type)).toEqual(["SIGNATURE", "CHECKBOX", "RADIO"])
	})
})
