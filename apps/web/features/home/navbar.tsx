"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Link from "next/link"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcherLoader } from "@/core/components/theme-switcher-loader"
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
import { LandingAccountMenuLoader } from "@/features/home/components/landing-account-menu-loader"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

export type NavbarItem = {
	label: string
	href: string
}

export const defaultNavItems: NavbarItem[] = [
	{ label: "How it works", href: "#how-it-works" },
	{ label: "Solutions", href: "#solutions" },
	{ label: "Pricing", href: "#get-started" },
	{ label: "FAQs", href: "#faqs" },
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
		<header
			className={cn(
				"fixed inset-x-0 top-0 z-50 transition-[padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
				isScrolled ? "px-0 pt-0" : "px-3 pt-3 sm:px-4 sm:pt-4"
			)}
		>
			<nav
				className={cn(
					"mx-auto flex h-14 items-center gap-4 border transition-[max-width,border-radius,background-color,box-shadow,backdrop-filter,padding,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
					isScrolled
						? "border-b-border/40 bg-background/45 max-w-full rounded-none border-x-0 border-t-0 px-4 shadow-none backdrop-blur-xl sm:px-6"
						: "border-border/60 bg-background/55 max-w-7xl rounded-2xl px-3 shadow-sm backdrop-blur-xl"
				)}
			>
				<Logo href={"/" as Route} text="Quanby Legal" size="default" />
				<div className="ml-auto hidden items-center gap-1 lg:flex">
					{items.map(item =>
						item.href.startsWith("#") ? (
							<a
								key={item.href}
								href={item.href}
								className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "font-medium")}
							>
								{item.label}
							</a>
						) : (
							<Link
								key={item.href}
								href={item.href as Route}
								className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "font-medium")}
							>
								{item.label}
							</Link>
						)
					)}
				</div>
				<div className="ml-auto flex items-center gap-2 lg:ml-2">
					<ThemeSwitcherLoader />
					{user ? (
						<LandingAccountMenuLoader user={user} homeHref={homeHref} />
					) : (
						<>
							<Link
								href={"/login" as Route}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"hidden font-medium sm:inline-flex"
								)}
							>
								Log in
							</Link>
							<Link href={"/register" as Route} className={buttonVariants({ size: "sm" })}>
								Notarize now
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
							<span className="flex size-4 flex-col justify-center gap-1" aria-hidden>
								<span className="bg-current block h-0.5 w-4 rounded-full" />
								<span className="bg-current block h-0.5 w-4 rounded-full" />
								<span className="bg-current block h-0.5 w-4 rounded-full" />
							</span>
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
