import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import {
	KYC_IN_PROGRESS_HREF,
	KycUnfinishedCard,
	platformQuickActions,
	showKycOverviewCard,
	subOrgQuickActions,
} from "./admin-overview-content"

vi.mock("next/link", () => ({
	default: ({
		children,
		href,
		className,
	}: {
		children: React.ReactNode
		href: string
		className?: string
	}) => (
		<a href={href} className={className}>
			{children}
		</a>
	),
}))

const kyc = {
	inProgress: 7,
	startedLast7Days: 2,
	startedOlder: 5,
	approved: 11,
	autoDeclined: 3,
	manuallyApproved: 4,
	manuallyDeclined: 1,
}

describe("admin overview quick actions", () => {
	it("keeps the Users & Roles shortcut for platform admins", () => {
		expect(platformQuickActions).toContainEqual(
			expect.objectContaining({ href: "/admin/users", label: "Review suspended user accounts" })
		)
	})

	it("does not send firm admins to Users & Roles", () => {
		expect(subOrgQuickActions.map(action => action.href)).not.toContain("/admin/users")
		expect(subOrgQuickActions.map(action => action.label).join(" ")).not.toMatch(/users/i)
	})
})

describe("unfinished KYC card", () => {
	it("is only for platform admins who can open identity audits", () => {
		expect(showKycOverviewCard("admin")).toBe(true)
		expect(showKycOverviewCard("super_admin")).toBe(true)
		expect(showKycOverviewCard("sub_org_admin")).toBe(false)
		expect(showKycOverviewCard(undefined)).toBe(false)
	})

	it("labels unfinished starts, splits the last 7 days from older, and links to that filter", () => {
		render(<KycUnfinishedCard kyc={kyc} />)

		const link = screen.getByRole("link", { name: /started kyc, not finished/i })
		expect(link).toHaveAttribute("href", KYC_IN_PROGRESS_HREF)
		expect(link).toHaveTextContent("7")
		expect(link).toHaveTextContent("2 submitted in the last 7 days")
		expect(link).toHaveTextContent("5 older")
		expect(link).toHaveTextContent("Approved")
		expect(link).toHaveTextContent("11")
		expect(link).toHaveTextContent("Auto-declined")
		expect(link).toHaveTextContent("3")
		expect(link).toHaveTextContent("Manually approved")
		expect(link).toHaveTextContent("4")
		expect(link).toHaveTextContent("Manually declined")
		expect(link).toHaveTextContent("1")
		expect(link).toHaveTextContent("View these records")
		expect(link).not.toHaveTextContent(/in progress|waiting/i)
	})
})
