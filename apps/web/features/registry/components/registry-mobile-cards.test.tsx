import * as React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MonthlyBookNavigator } from "./monthly-book-navigator"
import { RegistryFiltersToolbar } from "./registry-filters-toolbar"

const viewport = vi.hoisted(() => ({ mobile: true }))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => viewport.mobile }))
vi.mock("./ledger-signature-dialog", () => ({
	LedgerSignatureDialog: ({ open }: { open: boolean }) =>
		open ? <div data-testid="ledger-signature-dialog">Signature dialog</div> : null,
}))

const ACTIVE = "2026-12" as never

function renderNavigator(overrides: Partial<React.ComponentProps<typeof MonthlyBookNavigator>> = {}) {
	const props = {
		bookKey: ACTIVE,
		activeBookKey: ACTIVE,
		entryCount: 13,
		onSelectBook: vi.fn(),
		onSubmitBook: vi.fn(),
		...overrides,
	}
	render(<MonthlyBookNavigator {...props} />)
	return props
}

function renderToolbar(overrides: Partial<React.ComponentProps<typeof RegistryFiltersToolbar>> = {}) {
	const props: React.ComponentProps<typeof RegistryFiltersToolbar> = {
		search: "",
		onSearchChange: vi.fn(),
		bookFilter: ACTIVE,
		onBookFilterChange: vi.fn(),
		bookOptions: [{ value: ACTIVE, label: "Book 12 — December 2026" }] as never,
		activeBookKey: ACTIVE,
		sortBy: "book",
		onSortChange: vi.fn(),
		actTypeFilter: "all",
		onActTypeFilterChange: vi.fn(),
		pendingSyncCount: 0,
		onRecordIncomplete: vi.fn(),
		onBulkSync: vi.fn(),
		onExportCsv: vi.fn(),
		onExportPdf: vi.fn(),
		...overrides,
	}
	render(<RegistryFiltersToolbar {...props} />)
	return props
}

beforeEach(() => {
	viewport.mobile = true
})

describe("MonthlyBookNavigator (mobile)", () => {
	it("flanks the book title with 44px icon buttons that keep their accessible names", async () => {
		const props = renderNavigator()
		const prev = screen.getByRole("button", { name: "Previous month" })
		const next = screen.getByRole("button", { name: "Next month" })
		expect(prev.className).toContain("size-11")
		expect(next.className).toContain("size-11")
		expect(screen.getByText(/Book 12/)).toBeTruthy()
		expect(screen.getByText("13 entries notarized this month")).toBeTruthy()

		await userEvent.click(prev)
		await userEvent.click(next)
		expect(props.onSelectBook).toHaveBeenNthCalledWith(1, "2026-11")
		expect(props.onSelectBook).toHaveBeenNthCalledWith(2, "2027-01")
	})

	it("renders a full-width primary submit button that calls the existing handler", async () => {
		const props = renderNavigator()
		const submit = screen.getByRole("button", { name: "Submit book to SCP / ENA" })
		expect(submit.className).toContain("w-full")
		expect(submit.className).toContain("h-11")
		await userEvent.click(submit)
		expect(props.onSubmitBook).toHaveBeenCalledTimes(1)
	})

	it("omits the submit button when there is no submit handler", () => {
		renderNavigator({ onSubmitBook: undefined })
		expect(screen.queryByRole("button", { name: "Submit book to SCP / ENA" })).toBeNull()
	})
})

describe("MonthlyBookNavigator (desktop)", () => {
	it("keeps the original text buttons and compact secondary submit button", () => {
		viewport.mobile = false
		renderNavigator()
		expect(screen.queryByTestId("monthly-book-navigator-mobile")).toBeNull()
		const prev = screen.getByRole("button", { name: "Previous month" })
		expect(prev.textContent).toContain("Previous month")
		expect(prev.className).not.toContain("size-11")
		const submit = screen.getByRole("button", { name: "Submit book to SCP / ENA" })
		expect(submit.className).not.toContain("w-full")
	})
})

describe("RegistryFiltersToolbar (mobile)", () => {
	it("keeps the Search field and adds an icon-only Filters button of at least 44px", () => {
		renderToolbar()
		expect(screen.getByText("Search")).toBeTruthy()
		expect(screen.getByPlaceholderText("Doc no., entry no., document, NRID…")).toBeTruthy()
		const filters = screen.getByRole("button", { name: "Filters" })
		expect(filters.className).toContain("size-11")
		expect(filters.textContent?.trim()).toBe("")
	})

	it("opens a Filters sheet with the Monthly book, Sort and Act type controls and a Done button", async () => {
		renderToolbar()
		expect(screen.queryByRole("dialog")).toBeNull()
		await userEvent.click(screen.getByRole("button", { name: "Filters" }))

		const sheet = await screen.findByRole("dialog", { name: "Filters" })
		expect(within(sheet).getByText("Monthly book")).toBeTruthy()
		expect(within(sheet).getByText("Sort")).toBeTruthy()
		expect(within(sheet).getByText("Act type")).toBeTruthy()
		expect(within(sheet).getByText("Book 12 — December 2026")).toBeTruthy()
		expect(within(sheet).getByText("Latest page first")).toBeTruthy()
		expect(within(sheet).getByText("All act types")).toBeTruthy()

		await userEvent.click(within(sheet).getByRole("button", { name: "Done" }))
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull())
	})

	it("closes the sheet with Escape", async () => {
		renderToolbar()
		await userEvent.click(screen.getByRole("button", { name: "Filters" }))
		await screen.findByRole("dialog", { name: "Filters" })
		await userEvent.keyboard("{Escape}")
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull())
	})

	it("shows no badge when every filter is at its default", () => {
		renderToolbar()
		expect(screen.queryByTestId("registry-filters-badge")).toBeNull()
	})

	it.each([
		["monthly book", { bookFilter: "all" as const }, "1"],
		["sort", { sortBy: "newest" as const }, "1"],
		["act type", { actTypeFilter: "affidavit" as never }, "1"],
		[
			"all three",
			{ bookFilter: "all" as const, sortBy: "newest" as const, actTypeFilter: "deed_of_sale" as never },
			"3",
		],
	])("shows a badge when the %s filter is not at its default", (_name, overrides, count) => {
		renderToolbar(overrides)
		expect(screen.getByTestId("registry-filters-badge").textContent).toBe(count)
		expect(screen.getByRole("button", { name: "Filters" }).getAttribute("aria-describedby")).toBeTruthy()
	})

	it("keeps Record incomplete act visible with the existing action", async () => {
		const props = renderToolbar()
		await userEvent.click(screen.getByRole("button", { name: "Record incomplete act" }))
		expect(props.onRecordIncomplete).toHaveBeenCalledTimes(1)
	})

	it("moves ENP signature, Export CSV and Export PDF into a More menu with the same actions", async () => {
		const props = renderToolbar()
		expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull()
		expect(screen.queryByRole("button", { name: "Export PDF" })).toBeNull()

		await userEvent.click(screen.getByRole("button", { name: "More" }))
		await userEvent.click(await screen.findByRole("menuitem", { name: "Export CSV" }))
		expect(props.onExportCsv).toHaveBeenCalledTimes(1)

		await userEvent.click(screen.getByRole("button", { name: "More" }))
		await userEvent.click(await screen.findByRole("menuitem", { name: "Export PDF" }))
		expect(props.onExportPdf).toHaveBeenCalledTimes(1)

		await userEvent.click(screen.getByRole("button", { name: "More" }))
		await userEvent.click(await screen.findByRole("menuitem", { name: "ENP signature" }))
		expect(await screen.findByTestId("ledger-signature-dialog")).toBeTruthy()
	})

	it("opens the More menu with the keyboard", async () => {
		renderToolbar()
		const more = screen.getByRole("button", { name: "More" })
		more.focus()
		await userEvent.keyboard("{Enter}")
		expect(await screen.findAllByRole("menuitem")).toHaveLength(3)
		await userEvent.keyboard("{Escape}")
		await waitFor(() => expect(screen.queryByRole("menuitem")).toBeNull())
	})

	it("keeps the Sync all pending button visible when there are pending acts", async () => {
		const props = renderToolbar({ pendingSyncCount: 4 })
		await userEvent.click(screen.getByRole("button", { name: "Sync all pending (4)" }))
		expect(props.onBulkSync).toHaveBeenCalledTimes(1)
	})
})

describe("RegistryFiltersToolbar (desktop)", () => {
	beforeEach(() => {
		viewport.mobile = false
	})

	it("renders the original inline layout", async () => {
		const props = renderToolbar()
		expect(screen.queryByTestId("registry-filters-toolbar-mobile")).toBeNull()
		expect(screen.queryByRole("button", { name: "Filters" })).toBeNull()
		expect(screen.queryByRole("button", { name: "More" })).toBeNull()
		expect(screen.getByText("Monthly book")).toBeTruthy()
		expect(screen.getByText("Sort")).toBeTruthy()
		expect(screen.getByText("Act type")).toBeTruthy()

		await userEvent.click(screen.getByRole("button", { name: "Export CSV" }))
		await userEvent.click(screen.getByRole("button", { name: "Export PDF" }))
		await userEvent.click(screen.getByRole("button", { name: "ENP signature" }))
		expect(props.onExportCsv).toHaveBeenCalledTimes(1)
		expect(props.onExportPdf).toHaveBeenCalledTimes(1)
		expect(screen.getByTestId("ledger-signature-dialog")).toBeTruthy()
	})

	it("hides the ENP signature control when the viewer cannot edit it (secretary)", () => {
		renderToolbar({ canEditLedgerSignature: false })
		expect(screen.queryByRole("button", { name: "ENP signature" })).toBeNull()
		expect(screen.queryByTestId("ledger-signature-dialog")).toBeNull()
		// Viewing and exporting the register still works.
		expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy()
		expect(screen.getByRole("button", { name: "Export PDF" })).toBeTruthy()
	})
})