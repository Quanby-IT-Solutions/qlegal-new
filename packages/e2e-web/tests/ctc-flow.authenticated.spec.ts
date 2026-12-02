/**
 * RON-156: Certified True Copy read-only e2e checks on a seeded environment.
 *
 * Runs in the authenticated project with the shared principal session. Each check needs a seeded
 * record and skips without it (agents never seed; Master Ronnie seeds e2e data):
 * - E2E_CTC_RELEASED_TITLE: a Notarized record whose CTC request is Certified / Released.
 * - E2E_CTC_DENIED_TITLE: a Notarized record whose CTC request was denied with a letter.
 * - E2E_CTC_OPEN_TITLE: a Notarized record with an open CTC request (any stage before release).
 */
import { expect, test, type Page } from "@playwright/test"

const RELEASED = process.env.E2E_CTC_RELEASED_TITLE
const DENIED = process.env.E2E_CTC_DENIED_TITLE
const OPEN = process.env.E2E_CTC_OPEN_TITLE

async function notarizedRow(page: Page, title: string) {
	await page.goto("/notarized")
	const row = page.locator("tr, li, article, [data-slot=card]").filter({ hasText: title }).first()
	await expect(row).toBeVisible()
	return row
}

test.describe("Certified True Copy on the Notarized page", () => {
	test("an open request links to its request page", async ({ page }) => {
		test.skip(!OPEN, "E2E_CTC_OPEN_TITLE is not seeded")
		const row = await notarizedRow(page, OPEN!)
		const link = row.getByRole("link", { name: "View CTC request" })
		await expect(link).toHaveAttribute("href", /\/upload-document\/[^/]+$/)
		await link.click()
		await expect(page.getByRole("region", { name: "Certified True Copy request" })).toBeVisible()
	})

	test("a denied request shows the reason and the Denial letter, with no payment", async ({ page }) => {
		test.skip(!DENIED, "E2E_CTC_DENIED_TITLE is not seeded")
		const row = await notarizedRow(page, DENIED!)
		await expect(row.getByText(/Reason:/)).toBeVisible()
		await expect(row.getByRole("button", { name: "Denial letter" })).toBeVisible()
		await row.getByRole("link", { name: "View CTC request" }).click()
		await expect(page.getByText("Request declined. No payment is due.")).toBeVisible()
		await expect(page.getByRole("button", { name: /pay/i })).toHaveCount(0)
	})

	test("a released request offers the certified copy download", async ({ page }) => {
		test.skip(!RELEASED, "E2E_CTC_RELEASED_TITLE is not seeded")
		const row = await notarizedRow(page, RELEASED!)
		await expect(row.getByText(/Certified \/ Released|Certified/)).toBeVisible()
		await row.getByRole("link", { name: "View CTC request" }).click()
		await expect(page.getByRole("button", { name: /certified (true )?copy/i }).first()).toBeVisible()
	})
})
