"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Link from "next/link"
import { Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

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
import { NotarioPhLogo } from "@/features/home/notarioph-logo"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

export type NavbarItem = {
	label: string
	href: string
}

export const defaultNavItems: NavbarItem[] = [
	{ label: "Features", href: "#features" },
	{ label: "Get started", href: "#get-started" },
	{ label: "Contact", href: "#contact" },
]

export function Navbar({
	user,
	homeHref = "/dashboard",
	items = defaultNavItems,
}: {
	user?: LandingAccountUser | null
	homeHref?: LandingHomeHref
	items?: NavbarItem[]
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
					"mx-auto flex h-14 max-w-7xl items-center gap-3 rounded-lg border px-3 transition-all sm:gap-4",
					isScrolled ? "bg-background/90 shadow-sm backdrop-blur" : "bg-background/70 backdrop-blur"
				)}
			>
				<NotarioPhLogo href={"/" as Route} size="default" variant="header" priority />
				<div className="ml-auto hidden items-center gap-0.5 md:flex">
					{items.map(item =>
						item.href.startsWith("#") ? (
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
						) : (
							<Link
								key={item.href}
								href={item.href as Route}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"px-2 font-medium lg:px-3"
								)}
							>
								{item.label}
							</Link>
						)
					)}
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

					<Sheet>
						<SheetTrigger
							render={
								<Button
									variant="ghost"
									size="icon-sm"
									className="md:hidden"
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
								{items.map(item =>
									item.href.startsWith("#") ? (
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
									) : (
										<SheetClose
											key={item.href}
											render={
												<Link
													href={item.href as Route}
													className={cn(
														buttonVariants({ variant: "ghost", size: "lg" }),
														"h-12 justify-start text-base font-medium"
													)}
												/>
											}
										>
											{item.label}
										</SheetClose>
									)
								)}
								{!user ? (
									<>
										<div className="bg-border my-2 h-px" aria-hidden />
										<SheetClose
											render={
												<Link
													href={"/login" as Route}
													className={cn(
														buttonVariants({ variant: "ghost", size: "lg" }),
														"h-12 justify-start text-base font-medium"
													)}
												/>
											}
										>
											Sign in
										</SheetClose>
									</>
								) : null}
							</nav>
						</SheetContent>
					</Sheet>
				</div>
			</nav>
		</header>
	)
}
