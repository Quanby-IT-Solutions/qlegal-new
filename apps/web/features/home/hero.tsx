"use client"

import type { Route } from "next"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const proofPoints = [
	"Supreme Court–aligned workflows",
	"Verified Identity in Every Session",
	"Secured and Encrypted Records",
	"24/7 Access",
]

const HeroOnboardingVisual = dynamic(
	() =>
		import("@/features/home/components/hero-onboarding-visual").then(
			mod => mod.HeroOnboardingVisual
		),
	{ ssr: false, loading: () => <div className="min-h-[420px] lg:min-h-[560px]" aria-hidden /> }
)

export function Hero({
	isLoggedIn = false,
	user,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	user?: LandingAccountUser | null
	homeHref?: LandingHomeHref
}) {
	return (
		<section className="relative isolate min-h-dvh overflow-hidden pt-28 pb-16">
			<div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)] bg-size-[24px_24px]" />
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/8 to-[rgb(233,30,140)]/8" />

			<div className="relative z-10 mx-auto grid w-full max-w-full min-w-0 grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:min-h-[calc(100dvh-7rem)] lg:grid-cols-[minmax(0,min(34rem,42%))_minmax(0,1fr)] lg:gap-6 lg:px-10 xl:grid-cols-[minmax(0,min(36rem,38%))_minmax(0,1fr)] xl:pr-10 xl:pl-20 2xl:pl-28">
				<div className="relative z-20 mx-auto w-full max-w-xl min-w-0 text-center lg:mx-0 lg:max-w-none lg:pr-2 lg:text-left">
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
								<p className="text-muted-foreground text-xs sm:text-sm">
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

					<h1 className="max-w-full text-3xl leading-[1.15] font-bold tracking-tight text-balance wrap-break-word sm:text-4xl md:text-5xl lg:text-5xl xl:text-6xl">
						<span className="inline bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
							24/7 Electronic Notarization
						</span>{" "}
						<span className="text-foreground">— Anywhere in the Philippines</span>
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-full text-base leading-relaxed text-pretty sm:max-w-2xl sm:text-lg lg:mx-0 lg:text-lg xl:text-xl">
						Upload your document, verify your identity, and complete notarization in a secure
						session with a commissioned Electronic Notary Public — anytime from the comfort of your
						home.
					</p>

					<div className="mt-8 flex w-full min-w-0 flex-col items-center gap-3 sm:flex-row sm:flex-wrap lg:justify-start">
						{isLoggedIn ? (
							<>
								<Link
									href={homeHref as Route}
									className={cn(buttonVariants({ size: "lg" }), "h-12 w-full px-6 sm:w-auto")}
								>
									{homeHref === "/admin"
										? "Go to admin"
										: homeHref === "/secretary"
											? "Go to secretary"
											: "Go to dashboard"}
								</Link>
								<a
									href="#demo"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									View demo
								</a>
							</>
						) : (
							<>
								<Link
									href={"/register" as Route}
									className={cn(buttonVariants({ size: "lg" }), "h-12 w-full px-6 sm:w-auto")}
								>
									Notarize now
								</Link>
								<a
									href="/talk-to-sales"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									Talk to sales
								</a>
								<a
									href="#demo"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									View demo
								</a>
							</>
						)}
					</div>

					{!isLoggedIn ? (
						<p className="text-muted-foreground mt-3 text-sm">
							Free Account · No Credit Card to Sign Up
						</p>
					) : null}

					<ul className="text-muted-foreground mx-auto mt-8 grid w-full max-w-md grid-cols-1 gap-x-8 gap-y-3 text-sm sm:max-w-lg sm:grid-cols-2 lg:mx-0">
						{proofPoints.map(point => (
							<li key={point} className="flex items-center justify-center gap-2 sm:justify-start">
								<span
									className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold leading-none text-white"
									aria-hidden
								>
									✓
								</span>
								<span className="text-left leading-snug">{point}</span>
							</li>
						))}
					</ul>
				</div>

				<HeroOnboardingVisual />
			</div>
		</section>
	)
}
