"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { Calendar03Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { HeroLoginQr } from "@/features/home/components/hero-login-qr"
import { HeroVisualStage } from "@/features/home/components/hero-visual-stage"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const proofPoints = [
	"Supreme Court–aligned workflows",
	"Verified Identity in Every Session",
	"Secured and Encrypted Records",
	"24/7 Access",
]

export function Hero({
	isLoggedIn = false,
	user,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	user?: LandingAccountUser | null
	homeHref?: HomeHref
}) {
	const [showDesktopStack, setShowDesktopStack] = React.useState(false)

	React.useEffect(() => {
		const media = window.matchMedia("(min-width: 1024px)")
		const sync = () => setShowDesktopStack(media.matches)
		sync()
		media.addEventListener("change", sync)
		return () => media.removeEventListener("change", sync)
	}, [])

	return (
		<section className="relative isolate min-h-[min(100dvh,60rem)] overflow-x-clip pt-28 pb-16">
			<div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)] bg-size-[24px_24px]" />
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/8 to-[rgb(233,30,140)]/8" />

			<div className="relative z-10 mx-auto w-full max-w-7xl min-w-0 px-4 min-[1920px]:max-w-[96rem] sm:px-6 lg:px-8">
				<div className="grid min-w-0 grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-8 xl:gap-10">
					<MotionEffect
						fade
						slide={{ direction: "up", offset: 24 }}
						transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
						className="relative z-20 mx-auto w-full max-w-xl min-w-0 text-center lg:mx-0 lg:max-w-none lg:pr-0 lg:text-left"
					>
						{isLoggedIn && user ? (
							<div className="bg-background/80 mb-6 inline-flex max-w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
								<Avatar className="size-11 shrink-0">
									{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
									<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-sm font-semibold text-white">
										{getInitials(user.name)}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0">
									<p className="text-sm font-semibold">You&apos;re signed in</p>
									<p className="text-muted-foreground text-justify text-xs sm:text-sm">
										Continue your notarization work from the dashboard.
									</p>
								</div>
							</div>
						) : null}

						<div className="border-border/50 bg-background/60 mb-6 inline-flex max-w-full items-center gap-3 rounded-full border px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md sm:gap-3.5 sm:px-3.5 sm:py-2.5">
							<div className="flex shrink-0 items-center -space-x-1.5">
								<span className="bg-background ring-border/60 relative z-10 flex size-9 items-center justify-center rounded-full ring-1 sm:size-10">
									<Image
										src="/partners/sc-ens-seal.png"
										alt="Supreme Court Electronic Notary Services seal"
										width={36}
										height={36}
										className="size-7 object-contain sm:size-8"
									/>
								</span>
								<span className="bg-background ring-border/60 relative flex size-9 items-center justify-center rounded-full ring-1 sm:size-10">
									<Image
										src="/partners/sc-seal.png"
										alt="Supreme Court of the Philippines seal"
										width={36}
										height={36}
										className="size-7 object-contain sm:size-8"
									/>
								</span>
							</div>
							<span className="bg-border/70 hidden h-6 w-px shrink-0 sm:block" aria-hidden />
							<div className="min-w-0 pr-1 text-left">
								<p className="text-muted-foreground text-[0.65rem] font-medium tracking-[0.18em] uppercase">
									Accreditation
								</p>
								<p className="text-foreground text-xs font-semibold tracking-[0.04em] sm:text-[0.8125rem]">
									Supreme Court Accredited ENF
								</p>
							</div>
						</div>

						<div className="flex w-full min-w-0 flex-col items-center gap-4 lg:items-start">
							<h1 className="w-full min-w-0 text-[2.5rem] leading-[1.15] font-bold tracking-tight text-balance sm:text-5xl md:text-6xl lg:text-6xl xl:max-w-[34rem] xl:text-6xl 2xl:max-w-[38rem] 2xl:text-7xl">
								<span className="inline bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
									Electronic Notarial Facility Built for the Digital Economy
								</span>
							</h1>
							<div className="mx-auto w-full max-w-full space-y-3 text-justify text-xs leading-relaxed text-pretty sm:text-base lg:mx-0 lg:text-base xl:max-w-[40rem] xl:text-lg">
								<p className="text-foreground font-semibold">
									Not just a place to ENotarize. A facility that connects trust.
								</p>
								<p className="text-muted-foreground">
									QLegal Electronic Notarization Facility connects businesses, clients, and
									Electronic Notaries Public through our NotarioPH by QLegal ecosystem supporting
									IEN, REN, identity verification, signing, records, compliance, and enterprise
									integration.
								</p>
								<p className="text-foreground font-semibold">
									One facility. One ecosystem. Digital trust at scale.
								</p>
							</div>
						</div>

						<div className="mt-8 flex w-full min-w-0 flex-col items-center gap-3 sm:flex-row sm:flex-wrap lg:justify-start">
							{isLoggedIn ? (
								<>
									<Link
										href={homeHref as Route}
										className={cn(
											buttonVariants({ size: "lg" }),
											"h-12 w-full px-7 text-base sm:w-auto sm:text-lg"
										)}
									>
										{homeHref === "/admin"
											? "Go to admin"
											: homeHref === "/secretary"
												? "Go to secretary"
												: homeHref === "/warehouse"
													? "Go to warehouse"
													: "Go to dashboard"}
									</Link>
									<Link
										href="https://notario.ph/consultation"
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full gap-3 px-6 text-base sm:w-auto sm:text-lg"
										)}
									>
										<Image
											src="/notarioph-icon.png"
											alt=""
											width={32}
											height={32}
											className="size-8 shrink-0 rounded bg-white object-contain"
										/>
										Book Notarization
									</Link>
								</>
							) : (
								<>
									<LandingNotarizeButton className="h-12 w-full px-6 sm:w-auto" />
									<Link
										href="https://notario.ph/consultation"
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full gap-2 px-7 text-base sm:w-auto sm:text-lg"
										)}
									>
										<HugeiconsIcon
											icon={Calendar03Icon}
											strokeWidth={1.75}
											className="size-5"
											aria-hidden
										/>
										Book a consultation
									</Link>
									<a
										href="/talk-to-sales"
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full px-7 text-base sm:w-auto sm:text-lg"
										)}
									>
										Talk to sales
									</a>
									<a
										href="#why-qlegal"
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full px-7 text-base sm:w-auto sm:text-lg"
										)}
									>
										Why QLegal
									</a>
								</>
							)}
						</div>
					</MotionEffect>

					<div className="relative z-0 flex w-full max-w-full min-w-0 flex-col gap-4 lg:sticky lg:top-28 lg:self-start xl:gap-5">
						{showDesktopStack ? (
							<HeroVisualStage variant="desktop" />
						) : (
							<HeroVisualStage variant="mobile" className="mx-auto w-full max-w-xl" />
						)}
						{!isLoggedIn ? <HeroLoginQr compact className="w-full shrink-0" /> : null}
					</div>
				</div>

				<ul className="text-muted-foreground mx-auto mt-10 grid w-full grid-cols-1 gap-x-8 gap-y-3.5 text-base sm:grid-cols-2 sm:text-lg lg:mx-0 lg:mt-12 lg:grid-cols-4 xl:gap-x-10">
					{proofPoints.map(point => (
						<li
							key={point}
							className="flex min-w-0 items-center justify-center gap-2.5 sm:justify-start"
						>
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="size-5 shrink-0 text-emerald-600 sm:size-[1.375rem]"
								aria-hidden
							/>
							<span className="min-w-0 text-left leading-snug lg:text-[clamp(0.875rem,1.05vw,1.125rem)]">
								{point}
							</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	)
}
