import { useEffect } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { QsignFieldPlacement, QsignPlacementDialog } from "./qsign-field-placement"

const { getSigningDocument, listSigningFields, replaceSigningFields } = vi.hoisted(() => ({
	getSigningDocument: vi.fn(),
	listSigningFields: vi.fn(),
	replaceSigningFields: vi.fn(),
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		qsignSigning: {
			getSigningDocument,
			listSigningFields,
			replaceSigningFields,
		},
	},
}))

vi.mock("@/core/components/ui/sonner", () => ({
	Toaster: () => <div data-testid="placement-toaster" />,
}))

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

const scope = {
	kind: "meeting" as const,
	appointmentId: "apt-1",
	documentFileObjectId: "file-1",
}
const signers = [
	{ id: "user-1", name: "Ana", email: "ana@example.com", role: "principal" as const },
]

function listedField() {
	return {
		id: "field-1",
		role: "principal" as const,
		type: "signature" as const,
		quicksignSignerId: null,
		signerUserId: "user-1",
		label: "Sign",
		page: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 40,
		rotation: 0 as const,
		signed: false,
	}
}

async function dragField() {
	const label = await screen.findByTestId("field-label-field-1")
	const handle = label.parentElement
	if (!handle) throw new Error("field drag handle is missing")
	fireEvent.pointerDown(handle, { pointerId: 1, clientX: 72, clientY: 140, button: 0 })
	fireEvent.pointerMove(handle, { pointerId: 1, clientX: 200, clientY: 260 })
	fireEvent.pointerUp(handle, { pointerId: 1, clientX: 200, clientY: 260 })
}

describe("placement debounce flush", () => {
	const rect = {
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		bottom: 792,
		right: 612,
		width: 612,
		height: 792,
		toJSON() {},
	}

	beforeEach(() => {
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		replaceSigningFields.mockReset()
		getSigningDocument.mockResolvedValue({ url: "https://files.example/meeting.pdf" })
		listSigningFields.mockResolvedValue([listedField()])
		Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true })
		window.matchMedia = vi.fn().mockImplementation((query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}))
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(rect)
		HTMLElement.prototype.setPointerCapture = () => undefined
		HTMLElement.prototype.releasePointerCapture = () => undefined
		HTMLElement.prototype.hasPointerCapture = () => true
	})

	function holdSave() {
		const order: string[] = []
		let release: () => void = () => undefined
		const gate = new Promise<void>(resolve => {
			release = resolve
		})
		replaceSigningFields.mockImplementation(async () => {
			order.push("save")
			await gate
			return { fields: [], plotCompletedAt: "2026-11-11T12:00:00.000Z" }
		})
		return {
			order,
			release,
			savedGeometry: () =>
				replaceSigningFields.mock.calls[0]?.[0] as
					| { fields: Array<{ x: number; y: number }> }
					| undefined,
		}
	}

	it("saves a move when Done happens inside the debounce, then refetches", async () => {
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		const hold = holdSave()
		const onSaved = vi.fn(() => {
			hold.order.push("refetch")
		})
		render(
			<QsignPlacementDialog
				open
				onOpenChange={next => {
					if (!next) hold.order.push("close")
					onOpenChange(next)
				}}
				onSaved={onSaved}
				scope={scope}
				signers={signers}
				documentName="Deed.pdf"
			/>
		)

		await dragField()
		expect(replaceSigningFields).not.toHaveBeenCalled()

		await user.click(screen.getByRole("button", { name: "Done" }))

		await waitFor(() => expect(hold.order).toEqual(["save"]))
		expect(hold.savedGeometry()?.fields[0]).toMatchObject({ x: 200, y: 260 })
		expect(hold.order).not.toContain("close")

		hold.release()
		await waitFor(() => expect(hold.order).toEqual(["save", "refetch", "close"]))
	})

	it("saves a move when the dialog closes inside the debounce, then refetches", async () => {
		const user = userEvent.setup()
		const hold = holdSave()
		const onSaved = vi.fn(() => {
			hold.order.push("refetch")
		})
		render(
			<QsignPlacementDialog
				open
				onOpenChange={next => {
					if (!next) hold.order.push("close")
				}}
				onSaved={onSaved}
				scope={scope}
				signers={signers}
				documentName="Deed.pdf"
			/>
		)

		await dragField()
		expect(replaceSigningFields).not.toHaveBeenCalled()

		await user.click(screen.getByRole("button", { name: "Close" }))

		await waitFor(() => expect(hold.order).toEqual(["save"]))
		expect(hold.savedGeometry()?.fields[0]).toMatchObject({ x: 200, y: 260 })
		hold.release()
		await waitFor(() => expect(hold.order).toEqual(["save", "refetch", "close"]))
	})

	it("saves a move when the editor unmounts inside the debounce", async () => {
		const hold = holdSave()
		const onSaved = vi.fn(() => {
			hold.order.push("refetch")
		})
		render(
			<QsignFieldPlacement
				scope={scope}
				signers={signers}
				documentName="Deed.pdf"
				onSaved={onSaved}
			/>
		)

		await dragField()
		expect(replaceSigningFields).not.toHaveBeenCalled()

		cleanup()

		await waitFor(() => expect(hold.order).toEqual(["save"]))
		expect(hold.savedGeometry()?.fields[0]).toMatchObject({ x: 200, y: 260 })
		hold.release()
		await waitFor(() => expect(hold.order).toEqual(["save", "refetch"]))
	})
})
