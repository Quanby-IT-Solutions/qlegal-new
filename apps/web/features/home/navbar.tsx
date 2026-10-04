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
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { LandingNotarizeLinkButton } from "@/features/home/components/landing-notarize-button"
import { LandingAccountMenu, type LandingAccountUser } from "@/features/home/landing-account-menu"

export type NavbarItem = {
	label: string
	href: string
}

export const defaultNavItems: NavbarItem[] = [
	{ label: "Book a consultation", href: "/consultation" },
	{ label: "Why QLegal", href: "#why-qlegal" },
	{ label: "How it works", href: "#how-it-works" },
	{ label: "Features", href: "#solutions" },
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
	homeHref?: HomeHref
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
					"mx-auto flex h-14 items-center gap-2 border transition-[max-width,border-radius,background-color,box-shadow,backdrop-filter,padding,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-4",
					isScrolled
						? "border-b-border/40 bg-background/45 max-w-full rounded-none border-x-0 border-t-0 px-4 shadow-none backdrop-blur-xl min-[1920px]:px-[max(1.5rem,calc((100vw-96rem)/2+1.5rem))] sm:px-6 xl:px-[max(1.5rem,calc((100vw-80rem)/2+1.5rem))]"
						: "border-border/60 bg-background/55 max-w-7xl rounded-2xl px-3 shadow-sm backdrop-blur-xl min-[1920px]:max-w-[96rem]"
				)}
			>
				<Logo href={"/" as Route} text="QLegal" size="default" />
				<div className="ml-auto hidden items-center gap-1 xl:flex">
					<Link
						href={"/enp-commission-application" as Route}
						className={cn(buttonVariants({ size: "sm" }), "font-medium")}
					>
						Apply as ENP
					</Link>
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
				<div className="ml-auto flex items-center gap-1 sm:gap-2 xl:ml-2">
					<ThemeSwitcher />
					{user ? (
						<LandingAccountMenu user={user} homeHref={homeHref} />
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
							<LandingNotarizeLinkButton size="sm" />
						</>
					)}

					<Sheet>
						<SheetTrigger
							render={
								<Button
									variant="ghost"
									size="icon-sm"
									className="xl:hidden"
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
								<SheetClose
									render={
										<Link
											href={"/enp-commission-application" as Route}
											className={cn(
												buttonVariants({ size: "lg" }),
												"h-12 justify-start text-base font-medium"
											)}
										/>
									}
								>
									Apply as ENP
								</SheetClose>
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
										<LandingNotarizeLinkButton
											size="lg"
											className="h-12 w-full justify-start text-base font-medium"
										/>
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
