"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Link from "next/link"
import { Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import { LandingAccountMenu, type LandingAccountUser } from "@/features/home/landing-account-menu"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const navItems = [
	{ label: "How it works", href: "#how-it-works" },
	{ label: "Features", href: "#features" },
	{ label: "Compliance", href: "#compliance" },
	{ label: "FAQs", href: "#faqs" },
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
				<Logo href={"/" as Route} text="Quanby Legal" size="default" />
				<div className="ml-auto hidden items-center gap-1 lg:flex">
					{navItems.map(item => (
						<a
							key={item.href}
							href={item.href}
							className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "font-medium")}
						>
							{item.label}
						</a>
					))}
				</div>
				<div className="ml-auto flex items-center gap-2 lg:ml-2">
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

					<Sheet>
						<SheetTrigger
							render={
								<Button
									variant="ghost"
									size="icon-sm"
									className="lg:hidden"
									aria-label="Open menu"
								/>
							}
						>
							<HugeiconsIcon icon={Menu01Icon} strokeWidth={2} />
						</SheetTrigger>
						<SheetContent side="right" className="w-72">
							<SheetHeader>
								<SheetTitle>Menu</SheetTitle>
							</SheetHeader>
							<nav className="flex flex-col gap-1 px-4 pb-4">
								{navItems.map(item => (
									<SheetClose
										key={item.href}
										render={
											<a
												href={item.href}
												className={cn(
													buttonVariants({ variant: "ghost", size: "lg" }),
													"h-12 justify-start text-base font-medium"
												)}
											/>
										}
									>
										{item.label}
									</SheetClose>
								))}
							</nav>
						</SheetContent>
					</Sheet>
				</div>
			</nav>
		</header>
	)
}
