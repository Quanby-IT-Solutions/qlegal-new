"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Link from "next/link"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { LandingAccountMenu, type LandingAccountUser } from "@/features/home/landing-account-menu"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const navItems = [
	{ label: "Features", href: "#features" },
	{ label: "Compliance", href: "#compliance" },
	{ label: "Get started", href: "#get-started" },
	{ label: "Contact", href: "#contact" },
]

export function Navbar({
	user,
	homeHref = "/dashboard",
}: {
	user?: LandingAccountUser | null
	homeHref?: LandingHomeHref
}) {
	const [isScrolled, setIsScrolled] = useState(false)

	useEffect(() => {
		const handleScroll = () => setIsScrolled(window.scrollY > 24)
		window.addEventListener("scroll", handleScroll, { passive: true })
		handleScroll()
		return () => window.removeEventListener("scroll", handleScroll)
	}, [])

	return (
		<header className="fixed inset-x-0 top-0 z-50 px-3 pt-3">
			<nav
				className={cn(
					"mx-auto flex h-14 max-w-7xl items-center gap-4 rounded-lg border px-3 transition-all",
					isScrolled ? "bg-background/90 shadow-sm backdrop-blur" : "bg-background/70 backdrop-blur"
				)}
			>
				<NotarioPhLogo href={"/" as Route} size="default" showWordmark priority />
				<div className="ml-auto hidden items-center gap-0.5 md:flex">
					{navItems.map(item => (
						<a
							key={item.href}
							href={item.href}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"px-2 font-medium lg:px-3"
							)}
						>
							{item.label}
						</a>
					))}
				</div>
				<div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 md:ml-2">
					<ThemeSwitcher />
					{user ? (
						<LandingAccountMenu user={user} homeHref={homeHref} />
					) : (
						<>
							<Link
								href={"/login" as Route}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"hidden sm:inline-flex"
								)}
							>
								Sign in
							</Link>
							<Link href={"/register" as Route} className={buttonVariants({ size: "sm" })}>
								Get Started
							</Link>
						</>
					)}
				</div>
			</nav>
		</header>
	)
}
