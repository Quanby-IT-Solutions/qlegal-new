"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Link from "next/link"
import { Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import type { UserProfile } from "@repo/contracts"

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
import { LandingAccountMenu, type LandingAccountUser } from "@/features/home/landing-account-menu"
import { createAccountHref, signInHref } from "@/features/home/lib/landing-cta-urls"
import { defaultNavItems, type NavbarItem } from "@/features/home/lib/landing-nav-items"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"

export function Navbar({
	user,
	homeHref = "/dashboard",
	role,
	items = defaultNavItems,
}: {
	user?: LandingAccountUser | null
	homeHref?: HomeHref
	role?: UserProfile["role"] | null
	items?: NavbarItem[]
}) {
	const [isScrolled, setIsScrolled] = useState(false)
	const shouldReduceMotion = Boolean(useReducedMotion())

	useEffect(() => {
		const handleScroll = () => setIsScrolled(window.scrollY > 24)
		window.addEventListener("scroll", handleScroll, { passive: true })
		handleScroll()
		return () => window.removeEventListener("scroll", handleScroll)
	}, [])

	return (
		<motion.header
			data-landing-navbar
			initial={shouldReduceMotion ? false : { opacity: 0, y: -10 }}
			animate={{ opacity: 1, y: 0 }}
			transition={
				shouldReduceMotion
					? { duration: 0 }
					: { type: "tween", duration: 0.4, ease: "easeOut" }
			}
			className={cn(
				"fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
				isScrolled
					? "border-border/60 bg-background/85 shadow-sm backdrop-blur-xl"
					: "border-transparent bg-transparent"
			)}
		>
			<nav
				className={cn(
					"mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-4 transition-[height] duration-300 min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] sm:h-16 sm:gap-3 sm:px-6 lg:px-8 xl:max-w-[88rem] xl:px-10 2xl:max-w-[100rem] 2xl:px-12",
					isScrolled && "h-12 sm:h-14"
				)}
			>
				<NotarioPhLogo
					href={"/" as Route}
					size="sm"
					variant="header"
					priority
					className="origin-left max-[380px]:-mr-5 max-[380px]:scale-85 sm:scale-105"
				/>

				{/* Keep the full navigation for widths that can fit the links and account actions. */}
				<div className="hidden min-w-max flex-1 items-center justify-center gap-0.5 2xl:flex">
					{items.map(item =>
						item.external || item.href.startsWith("#") ? (
							<a
								key={`${item.label}-${item.href}`}
								href={item.href}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"text-foreground/80 font-medium"
								)}
							>
								{item.label}
							</a>
						) : (
							<Link
								key={`${item.label}-${item.href}`}
								href={item.href as Route}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"text-foreground/80 font-medium"
								)}
							>
								{item.label}
							</Link>
						)
					)}
				</div>

				<div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
					<QuanbyLegalAttribution className="w-16 sm:w-24 xl:w-28" />
					<ThemeSwitcher />
					{user ? (
						<LandingAccountMenu user={user} homeHref={homeHref} role={role} />
					) : (
						<>
							{/* Auth CTAs only when center nav is visible — otherwise they live in the sheet */}
							<Link
								href={signInHref() as Route}
								className={cn(
									buttonVariants({ variant: "outline", size: "sm" }),
									"hidden font-medium 2xl:inline-flex"
								)}
							>
								Sign In
							</Link>
							<Link
								href={createAccountHref() as Route}
								className={cn(
									buttonVariants({ variant: "default", size: "sm" }),
									"hidden font-medium 2xl:inline-flex"
								)}
							>
								Create Free Account
							</Link>
						</>
					)}

					<Sheet>
						<SheetTrigger
							nativeButton
							render={
								<Button
									variant="ghost"
									size="icon-sm"
									className="2xl:hidden"
									aria-label="Open menu"
								/>
							}
						>
							<HugeiconsIcon icon={Menu01Icon} strokeWidth={2} />
						</SheetTrigger>
						<SheetContent side="right" className="w-[min(20rem,100vw)]">
							<SheetHeader>
								<SheetTitle>Menu</SheetTitle>
							</SheetHeader>
							<nav className="flex flex-col gap-1 px-4 pb-4">
								{items.map(item =>
									item.external || item.href.startsWith("#") ? (
										<SheetClose
											key={`${item.label}-${item.href}`}
											nativeButton={false}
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
											key={`${item.label}-${item.href}`}
											nativeButton={false}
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
											nativeButton={false}
											render={
												<Link
													href={signInHref() as Route}
													className={cn(
														buttonVariants({ variant: "outline", size: "lg" }),
														"h-12 w-full justify-center text-base font-medium"
													)}
												/>
											}
										>
											Sign In
										</SheetClose>
										<SheetClose
											nativeButton={false}
											render={
												<Link
													href={createAccountHref() as Route}
													className={cn(
														buttonVariants({ variant: "default", size: "lg" }),
														"h-12 w-full justify-center text-base font-medium"
													)}
												/>
											}
										>
											Create Free Account
										</SheetClose>
									</>
								) : null}
							</nav>
						</SheetContent>
					</Sheet>
				</div>
			</nav>
		</motion.header>
	)
}
