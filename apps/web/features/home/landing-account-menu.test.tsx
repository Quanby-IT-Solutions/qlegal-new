import { cloneElement, type ReactElement, type ReactNode } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { HomeHref } from "@/features/auth/lib/admin-role"

import { LandingAccountMenu, type LandingAccountUser } from "./landing-account-menu"

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock("@/core/components/ui/dropdown-menu", () => {
	function Menu({ children }: { children?: ReactNode }) {
		return <div>{children}</div>
	}
	function Trigger({
		children,
		...props
	}: {
		children?: ReactNode
		className?: string
		"aria-label"?: string
	}) {
		return (
			<button type="button" {...props}>
				{children}
			</button>
		)
	}
	function Content({ children }: { children?: ReactNode }) {
		return <div>{children}</div>
	}
	function Separator() {
		return <hr />
	}
	function Item({
		children,
		render,
	}: {
		children?: ReactNode
		render?: ReactElement
	}) {
		if (render) {
			return cloneElement(render, {}, children)
		}
		return <div>{children}</div>
	}
	return {
		DropdownMenu: Menu,
		DropdownMenuTrigger: Trigger,
		DropdownMenuContent: Content,
		DropdownMenuSeparator: Separator,
		DropdownMenuItem: Item,
	}
})

const orgAdmin: LandingAccountUser = {
	name: "Alamil Org Admin",
	email: "alamilorgadmin@yopmail.com",
}

function renderMenu(props: {
	user: LandingAccountUser
	homeHref?: HomeHref
	role?: "client" | "enp" | "admin" | "super_admin" | "sub_org_admin" | "maxwell" | "secretary"
}) {
	render(<LandingAccountMenu {...props} />)
}

describe("LandingAccountMenu", () => {
	it("sends an organization admin to /admin/profile and keeps the Admin item", () => {
		renderMenu({ user: orgAdmin, homeHref: "/admin", role: "sub_org_admin" })

		expect(screen.getByRole("link", { name: /my profile/i })).toHaveAttribute(
			"href",
			"/admin/profile"
		)
		expect(screen.getByRole("link", { name: /^admin$/i })).toHaveAttribute("href", "/admin")
	})

	it.each(["admin", "super_admin", "maxwell"] as const)("sends %s to /admin/profile", role => {
		renderMenu({
			user: { name: "Admin User" },
			homeHref: role === "maxwell" ? "/admin/messages" : "/admin",
			role,
		})

		expect(screen.getByRole("link", { name: /my profile/i })).toHaveAttribute(
			"href",
			"/admin/profile"
		)
	})

	it("keeps a client's My profile link on /profile", () => {
		renderMenu({ user: { name: "Maya Cruz" }, homeHref: "/dashboard", role: "client" })

		expect(screen.getByRole("link", { name: /my profile/i })).toHaveAttribute("href", "/profile")
		expect(screen.getByRole("link", { name: /dashboard/i })).toHaveAttribute("href", "/dashboard")
	})

	it("keeps an ENP's My profile link on /profile", () => {
		renderMenu({ user: { name: "Alex ENP" }, homeHref: "/dashboard", role: "enp" })

		expect(screen.getByRole("link", { name: /my profile/i })).toHaveAttribute("href", "/profile")
	})
})
