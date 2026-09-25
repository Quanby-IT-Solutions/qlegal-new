"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { WarehouseThemeScope } from "@/features/warehouse-tokens/components/warehouse-theme-scope"
import { QUANBY_LEGAL_BRAND } from "@/features/warehouse-tokens/lib/quanby-legal-brand"

const AUTH_HOME_HREF = "/" as Route

const BRAND_CTAS = [
	{ label: "Book a Demo", href: "/talk-to-sales" as Route },
	{ label: "Talk to Sales", href: "/talk-to-sales" as Route },
	{ label: "Get QLegal", href: "/register" as Route },
] as const

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
	/** Signup needs extra width for terms; compare is for account-type cards. */
	formWidth?: "narrow" | "wide" | "compare"
	/**
	 * `card` — standard sign-in / sign-up dialog chrome.
	 * `plain` — no dialog card (e.g. account-type chooser before auth).
	 */
	contentVariant?: "card" | "plain"
	/** Warehouse operator sign-in uses Quanby Legal tokens. */
	brand?: "quanby"
}

const fadeUpItem = {
	hidden: { opacity: 0, y: 14 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.32, ease: "easeOut" as const },
	},
}

const fadeLeftItem = {
	hidden: { opacity: 0, x: -18 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.38, ease: "easeOut" as const },
	},
}

const staggerContainer = {
	hidden: {},
	visible: {
		transition: { staggerChildren: 0.07, delayChildren: 0.04 },
	},
}

const formStaggerContainer = {
	hidden: {},
	visible: {
		transition: { staggerChildren: 0.09, delayChildren: 0.08 },
	},
}

const FORM_FLOATING_ORBS = [
	{
		className: "top-[4%] right-[4%] size-64 bg-primary/28",
		duration: 16,
		drift: { y: 22, x: 14 },
	},
	{
		className: "top-[32%] -left-20 size-72 bg-fuchsia-500/18",
		duration: 20,
		drift: { y: -18, x: 16 },
	},
	{
		className: "right-[12%] bottom-[8%] size-56 bg-violet-400/20",
		duration: 18,
		drift: { y: 16, x: -12 },
	},
	{
		className: "bottom-[34%] left-[22%] size-40 bg-primary/14",
		duration: 22,
		drift: { y: -14, x: -10 },
	},
	{
		className: "top-[58%] right-[36%] size-28 bg-rose-400/12",
		duration: 14,
		drift: { y: 12, x: 8 },
	},
] as const

function AuthFormFloatingOrbs({ paused }: { paused: boolean }) {
	return (
		<div className="dark:hidden">
			{FORM_FLOATING_ORBS.map((orb, index) => (
				<motion.div
					key={index}
					className={cn("absolute rounded-full blur-3xl", orb.className)}
					animate={
						paused
							? undefined
							: {
									y: [0, orb.drift.y, 0],
									x: [0, orb.drift.x, 0],
									scale: [1, 1.06, 1],
								}
					}
					transition={
						paused
							? undefined
							: {
									duration: orb.duration,
									repeat: Infinity,
									ease: "easeInOut",
								}
					}
				/>
			))}
		</div>
	)
}

function BrandPanelLogo({ brand }: { brand?: "quanby" }) {
	if (brand === "quanby") {
		return (
			<a
				href={QUANBY_LEGAL_BRAND.siteUrl}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={QUANBY_LEGAL_BRAND.name}
				className="w-fit rounded-md transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
			>
				<Image
					src="/qlegal_long.png"
					alt={QUANBY_LEGAL_BRAND.name}
					width={280}
					height={72}
					priority
					className="h-12 w-auto object-contain brightness-0 invert md:h-14"
				/>
			</a>
		)
	}

	return (
		<Link
			href={AUTH_HOME_HREF}
			aria-label="Go to QLegal home"
			className="w-fit rounded-md transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
		>
			<Image
				src="/qlegal_long.png"
				alt="QLegal"
				width={280}
				height={72}
				priority
				className="h-12 w-auto object-contain brightness-0 invert md:h-14"
			/>
		</Link>
	)
}

function BrandPanelCopy({ brand }: { brand?: "quanby" }) {
	if (brand === "quanby") {
		return (
			<>
				<h1 className="max-w-md text-2xl leading-tight font-semibold tracking-tight text-white md:text-3xl xl:text-4xl">
					Quanby Legal token warehouse
				</h1>
				<p className="max-w-md text-justify text-sm leading-relaxed text-white/80 md:text-base">
					Stock platform inventory and supply tokens to the NotarioPH network. This console is
					reserved for authorized Quanby Legal operators only.
				</p>
			</>
		)
	}

	return (
		<>
			<h1 className="max-w-md text-2xl leading-tight font-semibold tracking-tight text-white md:text-3xl xl:text-4xl">
				Digital Notarization Made Secure, Simple, and Trusted.
			</h1>
			<p className="max-w-md text-justify text-sm leading-relaxed text-white/80 md:text-base">
				Powering trusted digital notarization across every industry. From legal and real estate to
				banking, healthcare, energy, government and corporate services. Our platform brings document
				preparation, electronic signing, notarization, registry and compliance together in one
				secure workspace–accessible anytime, anywhere, 24/7 or by appointment.
			</p>
		</>
	)
}

export function AuthBrandShell({
	children,
	footer,
	desktopAlign = "center",
	formWidth = "narrow",
	contentVariant = "card",
	brand,
}: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	const shell = (
		<div className="auth-page bg-background relative flex min-h-dvh w-full flex-col overflow-x-hidden lg:flex-row">
			<aside className="bg-foreground text-background relative hidden w-full flex-col justify-between overflow-hidden border-r px-8 py-10 lg:flex lg:min-h-dvh lg:w-[38%] lg:max-w-[30rem] lg:shrink-0 lg:px-12 lg:py-14 xl:w-[36%]">
				<div
					className="pointer-events-none absolute inset-0"
					style={{
						background:
							"radial-gradient(ellipse 85% 75% at 50% 48%, rgb(110 35 150 / 0.98) 0%, rgb(55 16 85 / 0.98) 42%, rgb(18 6 32) 100%)",
					}}
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
				>
					<img
						src="/qlegal-mark.png"
						alt=""
						width={800}
						height={800}
						className="size-[min(40rem,92%)] max-w-none object-contain opacity-45 blur-[10px] select-none"
					/>
					<img
						src="/qlegal-mark.png"
						alt=""
						width={640}
						height={640}
						className="absolute size-[min(28rem,70%)] max-w-none object-contain opacity-40 blur-[6px] select-none xl:size-[32rem]"
					/>
				</div>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 opacity-[0.14]"
					style={{
						backgroundImage:
							"radial-gradient(circle at 1px 1px, rgb(255 255 255 / 0.35) 1px, transparent 0)",
						backgroundSize: "28px 28px",
					}}
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-1/2 size-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-400/18 blur-3xl"
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-black/30 to-transparent"
				/>

				<motion.div
					className="relative z-10 flex flex-col gap-10"
					variants={shouldReduceMotion ? undefined : staggerContainer}
					{...motionProps}
				>
					<motion.div variants={shouldReduceMotion ? undefined : fadeLeftItem}>
						<BrandPanelLogo brand={brand} />
					</motion.div>

					<motion.div
						className="space-y-4"
						variants={shouldReduceMotion ? undefined : fadeLeftItem}
					>
						<BrandPanelCopy brand={brand} />
					</motion.div>

					{brand !== "quanby" ? (
						<motion.div
							className="flex max-w-lg flex-wrap items-center gap-2"
							variants={shouldReduceMotion ? undefined : fadeLeftItem}
						>
							{BRAND_CTAS.map((cta, index) => {
								const isPrimary = index === BRAND_CTAS.length - 1
								const className = cn(
									buttonVariants({ size: "sm" }),
									"h-8 px-3 text-[0.75rem] font-medium tracking-wide",
									isPrimary
										? "bg-white text-[rgb(55,16,85)] shadow-sm hover:bg-white/90"
										: "border-white/20 bg-transparent text-white/95 hover:border-white/40 hover:bg-white/10"
								)

								return (
									<Link key={cta.label} href={cta.href} className={className}>
										{cta.label}
									</Link>
								)
							})}
						</motion.div>
					) : null}
				</motion.div>

				<motion.p
					className="relative z-10 text-xs text-white/50"
					initial={shouldReduceMotion ? false : { opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.4, delay: 0.35 }}
				>
					&copy; {new Date().getFullYear()} QLegal
				</motion.p>
			</aside>

			<div className="relative flex w-full flex-1 flex-col overflow-hidden dark:bg-[#14101c]">
				<div aria-hidden="true" className="pointer-events-none absolute inset-0">
					<AuthFormFloatingOrbs paused={shouldReduceMotion === true} />
					<div
						className="absolute inset-0 opacity-[0.28] dark:opacity-[0.06]"
						style={{
							backgroundImage:
								"radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--primary) 22%, transparent) 1px, transparent 0)",
							backgroundSize: "28px 28px",
						}}
					/>
					<div className="from-primary/[0.04] dark:from-primary/[0.02] absolute inset-0 bg-linear-to-br via-transparent to-fuchsia-500/[0.06] dark:to-fuchsia-500/[0.02]" />
				</div>
				<motion.div
					className="dark:border-border/60 dark:bg-card/80 absolute top-4 right-4 z-20 rounded-full border border-transparent p-0.5 sm:top-6 sm:right-6 dark:backdrop-blur-sm"
					initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.28, delay: 0.1 }}
				>
					<ThemeSwitcher />
				</motion.div>

				<motion.div
					className="border-primary/10 from-primary/5 relative z-10 border-b bg-linear-to-r to-transparent px-4 py-4 sm:px-6 lg:hidden"
					initial={shouldReduceMotion ? false : { opacity: 0, y: -10 }}
					animate={{ opacity: 1, y: 0 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
				>
					<Logo href={AUTH_HOME_HREF} text="QLegal" size="sm" />
				</motion.div>

				<div className="relative z-10 flex flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6 sm:py-8 lg:px-10 lg:py-10 xl:px-14">
					<div
						className={cn(
							"flex flex-1 flex-col",
							desktopAlign === "center" ? "justify-center" : "justify-start lg:pt-2"
						)}
					>
						<motion.div
							className={cn(
								"mx-auto flex w-full flex-col gap-4",
								formWidth === "compare"
									? "max-w-5xl"
									: formWidth === "wide"
										? "max-w-xl lg:max-w-2xl"
										: "max-w-[28rem]"
							)}
							variants={shouldReduceMotion ? undefined : formStaggerContainer}
							{...motionProps}
						>
							{contentVariant === "plain" ? (
								<div className="relative flex flex-col gap-4">
									{React.Children.map(children, (child, index) => (
										<motion.div
											key={index}
											variants={shouldReduceMotion ? undefined : fadeUpItem}
											className="w-full"
										>
											{child}
										</motion.div>
									))}
								</div>
							) : (
								<div className="auth-form-card border-border/70 bg-card ring-border/30 relative overflow-hidden rounded-2xl border p-5 shadow-lg ring-1 sm:p-6 lg:p-7 dark:border-white/12 dark:bg-[#2e2442] dark:shadow-[0_25px_50px_-12px_rgba(0,0,0,0.55)] dark:ring-white/8">
									<div
										aria-hidden="true"
										className="bg-primary/10 pointer-events-none absolute -top-20 -right-16 size-44 rounded-full blur-3xl dark:hidden"
									/>
									<div
										aria-hidden="true"
										className="pointer-events-none absolute -bottom-24 -left-10 size-40 rounded-full bg-fuchsia-500/10 blur-3xl dark:hidden"
									/>
									<div
										aria-hidden="true"
										className="via-primary/15 pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent to-transparent dark:via-white/10"
									/>
									<div className="relative flex flex-col gap-4">
										{React.Children.map(children, (child, index) => (
											<motion.div
												key={index}
												variants={shouldReduceMotion ? undefined : fadeUpItem}
												className="w-full"
											>
												{child}
											</motion.div>
										))}
									</div>
								</div>
							)}

							{footer ? (
								<motion.div
									className="w-full shrink-0"
									initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
									animate={{ opacity: 1, y: 0 }}
									transition={
										shouldReduceMotion
											? { duration: 0 }
											: { duration: 0.3, delay: 0.28, ease: "easeOut" }
									}
								>
									{footer}
								</motion.div>
							) : null}
						</motion.div>
					</div>
				</div>
			</div>
		</div>
	)

	if (brand === "quanby") {
		return <WarehouseThemeScope>{shell}</WarehouseThemeScope>
	}

	return shell
}
