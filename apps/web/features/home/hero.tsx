"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowRight01Icon,
	BankIcon,
	Building03Icon,
	CheckmarkCircle02Icon,
	File02Icon,
	JusticeScale01Icon,
	Key01Icon,
	Shield01Icon,
	ShieldUserIcon,
	SignatureIcon,
	SquareLock01Icon,
	Task01Icon,
	Time04Icon,
	Upload04Icon,
	UserAdd01Icon,
	UserCheck01Icon,
	UserIcon,
	UserMultiple02Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { HeroVisualStage } from "@/features/home/components/hero-visual-stage"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"

const proofPoints = [
	{
		icon: Shield01Icon,
		title: "Supreme Court-Accredited ENF",
		description:
			"Accredited Electronic Notarization Facility recognized by the Supreme Court of the Philippines.",
	},
	{
		icon: UserMultiple02Icon,
		title: "Secure Identity Verification",
		description:
			"Multi-layered identity verification ensures only you can complete your notarization.",
	},
	{
		icon: File02Icon,
		title: "IEN & REN Workflows",
		description: "Supports In-Person Electronic Notarization and Remote Electronic Notarization.",
	},
	{
		icon: SquareLock01Icon,
		title: "Secure & Encrypted Records",
		description: "Your documents and data are encrypted and stored with enterprise-grade security.",
	},
	{
		icon: Time04Icon,
		title: "Start Online 24/7",
		description: "Start your notarization online anytime, anywhere in the Philippines.",
	},
]

const notarizationSteps = [
	{
		number: "1",
		icon: UserAdd01Icon,
		title: "Create your account",
		description: "Sign up in minutes and set up your account.",
	},
	{
		number: "2",
		icon: Upload04Icon,
		title: "Submit your document",
		description: "Upload your eligible electronic document and provide details.",
	},
	{
		number: "3",
		icon: Shield01Icon,
		title: "Verify your identity",
		description: "Complete secure identity verification.",
	},
	{
		number: "4",
		icon: UserMultiple02Icon,
		title: "Connect with ENP",
		description: "Get matched with a commissioned ENP.",
	},
	{
		number: "5",
		icon: CheckmarkCircle02Icon,
		title: "Complete notarization",
		description: "Sign and receive your notarized document.",
	},
]

const securityCapabilities = [
	{
		icon: UserCheck01Icon,
		title: "Identity Verification",
		description: "Secure e-KYC and credential verification processes.",
	},
	{
		icon: Key01Icon,
		title: "Multi-Factor Authentication",
		description: "Additional account and transaction verification controls.",
	},
	{
		icon: ShieldUserIcon,
		title: "Liveness & Anti-Spoofing",
		description: "Technology designed to verify that participants are real, live persons.",
	},
	{
		icon: Video01Icon,
		title: "Secure Videoconferencing",
		description: "Remote session capabilities for applicable REN transactions.",
	},
	{
		icon: SignatureIcon,
		title: "Electronic Signatures & Notarial Seal",
		description: "Support for the required electronic execution workflow.",
	},
	{
		icon: Task01Icon,
		title: "Audit & Transaction Records",
		description: "Records supporting traceability and accountability throughout the transaction.",
	},
]

const audiencePaths = [
	{
		label: "Individuals",
		icon: UserIcon,
		title: "Need a Document Notarized?",
		description:
			"Start your electronic notarization online without unnecessary travel or long queues. QLegal helps you securely verify your identity and complete the required electronic notarial workflow with a commissioned Electronic Notary Public.",
		cta: { kind: "notarize" as const, label: "Start Notarization" },
	},
	{
		label: "Lawyers",
		icon: JusticeScale01Icon,
		title: "Become an Electronic Notary Public",
		description:
			"Apply to become an Electronic Notarial Commissioner with QLegal and obtain the applicable ENF Provider Certification required as part of the Supreme Court ENP application process.",
		cta: {
			kind: "link" as const,
			href: "/enp-commission-application",
			label: "ENP Application Guide",
		},
	},
	{
		label: "Businesses",
		icon: Building03Icon,
		title: "Electronic Notarization for Organizations",
		description:
			"Bring secure electronic notarization into your organization's document workflows. QLegal supports businesses, law firms and institutions with scalable, compliant, and secure digital document processes.",
		cta: { kind: "link" as const, href: "/talk-to-sales", label: "Talk to Our Enterprise Team" },
	},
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
	React.useLayoutEffect(() => {
		const previousScrollRestoration = window.history.scrollRestoration

		if (window.location.hash) return

		window.history.scrollRestoration = "manual"
		const frame = window.requestAnimationFrame(() => {
			window.scrollTo({ top: 0, left: 0 })
		})

		return () => {
			window.cancelAnimationFrame(frame)
			window.history.scrollRestoration = previousScrollRestoration
		}
	}, [])

	return (
		<section className="relative isolate overflow-hidden bg-white pt-24 pb-4 text-slate-950 dark:bg-slate-950 dark:text-white">
			<div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_18%,rgba(111,44,214,0.08),transparent_28%),radial-gradient(circle_at_88%_22%,rgba(168,85,247,0.16),transparent_32%)]" />
			<div className="absolute inset-x-0 top-0 h-px bg-slate-200 dark:bg-white/10" />

			<div className="relative z-10 mx-auto flex w-full max-w-[1840px] flex-col justify-start gap-5 px-4 sm:px-6 lg:px-8 xl:px-10">
				<div className="grid w-full min-w-0 grid-cols-1 items-start gap-8 motion-safe:animate-[landing-content-enter_520ms_cubic-bezier(0.22,1,0.36,1)_both] lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] xl:gap-10">
					<div className="relative z-20 mx-auto w-full max-w-2xl min-w-0 text-center lg:mx-0 lg:text-left">
						{isLoggedIn && user ? (
							<div className="mb-6 inline-flex max-w-full items-center gap-3 rounded-lg border border-slate-200 bg-white/85 px-4 py-3 text-left shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/10">
								<Avatar className="size-11 shrink-0">
									{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
									<AvatarFallback className="bg-[#4b008f] text-sm font-semibold text-white">
										{getInitials(user.name)}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0">
									<p className="text-sm font-semibold">You&apos;re signed in</p>
									<p className="text-sm text-slate-600 dark:text-white/70">
										Continue your notarization work from the dashboard.
									</p>
								</div>
							</div>
						) : null}

						<div className="mb-5 inline-flex max-w-full items-center gap-3 rounded-full bg-white/70 px-1 py-1 pr-4 text-left shadow-sm ring-1 ring-slate-200 backdrop-blur dark:bg-white/10 dark:ring-white/10">
							<div className="flex shrink-0 items-center -space-x-2">
								<span className="relative z-10 flex size-10 items-center justify-center rounded-full bg-white ring-1 ring-slate-200 dark:bg-white dark:ring-white/20">
									<Image
										src="/partners/sc-ens-seal.png"
										alt="Supreme Court Electronic Notary Services seal"
										width={40}
										height={40}
										className="size-8 object-contain"
									/>
								</span>
								<span className="flex size-10 items-center justify-center rounded-full bg-white ring-1 ring-slate-200 dark:bg-white dark:ring-white/20">
									<Image
										src="/partners/sc-seal.png"
										alt="Supreme Court of the Philippines seal"
										width={40}
										height={40}
										className="size-8 object-contain"
									/>
								</span>
							</div>
							<p className="min-w-0 text-sm leading-snug font-semibold text-slate-900 sm:text-base dark:text-white">
								Supreme Court-Accredited
								<br />
								Electronic Notarization Facility (ENF)
							</p>
						</div>

						<p className="mb-6 max-w-xl text-sm leading-6 text-slate-600 sm:text-base dark:text-white/70">
							QLegal is operated by Quanby Solutions, Inc., an accredited Electronic Notarization
							Facility Provider in the Philippines.
						</p>

						<div className="flex w-full min-w-0 flex-col items-center gap-4 lg:items-start">
							<h1 className="w-full min-w-0 text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl lg:text-[2.75rem] xl:text-[3.25rem]">
								Electronic Notarization in the Philippines{" "}
								<span className="text-[#6f2cd6]">Simple, Secure, and Supreme Court-Accredited</span>
							</h1>
							<p className="w-full max-w-2xl text-base leading-6 text-pretty text-slate-600 sm:text-[1.0625rem] dark:text-white/72">
								Start your electronic notarization from anywhere in the Philippines through QLegal,
								a Supreme Court-accredited Electronic Notarization Facility. Upload your eligible
								electronic document, securely verify your identity, and connect with a commissioned
								Electronic Notary Public (ENP) to complete the required electronic notarial process.
							</p>
						</div>

						<div className="mt-6 grid w-full min-w-0 grid-cols-1 items-center gap-3 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap lg:justify-start">
							{isLoggedIn ? (
								<Link
									href={homeHref as Route}
									className={cn(
										buttonVariants({ size: "lg" }),
										"h-12 w-full bg-[#4b008f] px-8 text-base hover:bg-[#3d0075] sm:w-auto"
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
							) : (
								<>
									<LandingNotarizeButton
										className="h-12 w-full bg-[#4b008f] px-8 text-base hover:bg-[#3d0075] sm:w-auto"
										children="Start Notarization"
									/>
									<Link
										href={"/enp-commission-application" as Route}
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full border-slate-200 bg-white px-8 text-base text-[#4b008f] shadow-sm hover:bg-slate-50 sm:w-auto dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
										)}
									>
										I&apos;m a Lawyer / ENP
									</Link>
								</>
							)}
						</div>

						{!isLoggedIn ? (
							<Link
								href={"/talk-to-sales" as Route}
								className="mt-4 inline-flex text-sm font-semibold text-[#6f2cd6] hover:text-[#4b008f]"
							>
								Electronic notarization for businesses and enterprises -&gt;
							</Link>
						) : null}
					</div>

					<HeroVisualStage variant="mobile" className="mt-2 lg:hidden" />
					<HeroVisualStage variant="desktop" className="hidden lg:block" />
				</div>

				<ul className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-[#eadfff] bg-white/85 shadow-sm backdrop-blur motion-safe:animate-[landing-content-enter_520ms_cubic-bezier(0.22,1,0.36,1)_120ms_both] sm:grid-cols-2 lg:grid-cols-5 dark:border-white/10 dark:bg-white/8">
					{proofPoints.map(point => (
						<li
							key={point.title}
							className="flex min-h-24 gap-4 border-[#eadfff] p-4 last:border-r-0 sm:border-r lg:min-h-28 dark:border-white/10"
						>
							<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#efe3ff] text-[#6f2cd6] dark:bg-white/10 dark:text-[#c4a2ff]">
								<HugeiconsIcon icon={point.icon} strokeWidth={2} className="size-6" aria-hidden />
							</span>
							<div>
								<p className="text-sm leading-snug font-bold text-[#4b008f] dark:text-white">
									{point.title}
								</p>
								<p className="mt-1 text-sm leading-5 text-slate-600 dark:text-white/65">
									{point.description}
								</p>
							</div>
						</li>
					))}
				</ul>

				<div className="w-full pt-8 motion-safe:animate-[landing-content-enter_520ms_cubic-bezier(0.22,1,0.36,1)_220ms_both]">
					<h2 className="text-center text-2xl leading-tight font-bold tracking-tight text-slate-950 dark:text-white">
						How Electronic Notarization Works
					</h2>

					<ol className="mt-4 grid w-full grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr]">
						{notarizationSteps.map((step, index) => (
							<React.Fragment key={step.number}>
								<li className="relative flex min-h-24 items-center gap-4 rounded-xl border border-[#eadfff] bg-white/85 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/8">
									<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#efe3ff] text-base font-bold text-[#6f2cd6] dark:bg-white/10 dark:text-[#c4a2ff]">
										{step.number}
									</span>
									<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-[#6f2cd6] shadow-sm ring-1 ring-[#eadfff] dark:bg-white/10 dark:text-[#c4a2ff] dark:ring-white/10">
										<HugeiconsIcon
											icon={step.icon}
											strokeWidth={2}
											className="size-5"
											aria-hidden
										/>
									</span>
									<div className="min-w-0">
										<p className="text-sm leading-snug font-bold text-slate-950 dark:text-white">
											{step.title}
										</p>
										<p className="mt-1 text-sm leading-5 text-slate-600 dark:text-white/65">
											{step.description}
										</p>
									</div>
								</li>
								{index < notarizationSteps.length - 1 ? (
									<li
										className="hidden items-center justify-center px-1 text-[#6f2cd6] lg:flex"
										aria-hidden
									>
										<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-5" />
									</li>
								) : null}
							</React.Fragment>
						))}
					</ol>
				</div>

				<div className="w-full pt-8 motion-safe:animate-[landing-content-enter_520ms_cubic-bezier(0.22,1,0.36,1)_300ms_both]">
					<h2 className="text-center text-2xl leading-tight font-bold tracking-tight text-slate-950 dark:text-white">
						Choose the Right Path for You
					</h2>
					<p className="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-600 sm:text-base dark:text-white/70">
						Secure, convenient electronic notarization workflows for individuals, lawyers, and
						organizations in the Philippines.
					</p>

					<div className="mt-8 grid w-full grid-cols-1 items-stretch gap-5 md:grid-cols-3 lg:gap-6">
						{audiencePaths.map(path => (
							<div
								key={path.label}
								className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#eadfff] bg-white/85 p-6 shadow-sm backdrop-blur transition-colors hover:border-[#c9a9ff] dark:border-white/10 dark:bg-white/8"
							>
								<div
									aria-hidden
									className="pointer-events-none absolute top-5 right-5 h-9 w-16 bg-[radial-gradient(currentColor_1.4px,transparent_1.4px)] [background-size:9px_9px] text-[#d9c4ff] opacity-70 dark:text-white/15"
								/>
								<div className="flex items-start gap-4">
									<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#efe3ff] text-[#6f2cd6] dark:bg-white/10 dark:text-[#c4a2ff]">
										<HugeiconsIcon
											icon={path.icon}
											strokeWidth={2}
											className="size-6"
											aria-hidden
										/>
									</span>
									<div className="min-w-0 pt-0.5">
										<p className="text-xs font-semibold tracking-[0.16em] text-[#6f2cd6] uppercase dark:text-[#c4a2ff]">
											{path.label}
										</p>
										<h3 className="mt-1 text-lg leading-snug font-bold text-slate-950 sm:min-h-[3.25rem] dark:text-white">
											{path.title}
										</h3>
									</div>
								</div>

								<p className="mt-4 text-sm leading-6 text-slate-600 dark:text-white/70">
									{path.description}
								</p>

								<div className="mt-auto pt-6">
									{path.cta.kind === "link" ? (
										<Link
											href={path.cta.href as Route}
											className={cn(
												buttonVariants({ variant: "outline", size: "lg" }),
												"h-11 w-full border-[#eadfff] bg-white px-6 text-sm text-[#4b008f] shadow-sm hover:bg-[#faf5ff] dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
											)}
										>
											{path.cta.label}
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												strokeWidth={2}
												className="ml-1.5 size-4"
												aria-hidden
											/>
										</Link>
									) : (
										<LandingNotarizeButton
											className="h-11 w-full bg-[#4b008f] px-6 text-sm hover:bg-[#3d0075]"
											children={
												<>
													{path.cta.label}
													<HugeiconsIcon
														icon={ArrowRight01Icon}
														strokeWidth={2}
														className="ml-1.5 size-4"
														aria-hidden
													/>
												</>
											}
										/>
									)}
								</div>
							</div>
						))}
					</div>
				</div>

				<div className="relative w-full overflow-hidden rounded-3xl border border-[#e6d8ff] bg-[linear-gradient(160deg,#f6efff_0%,#ffffff_45%,#faf4ff_100%)] p-6 shadow-sm backdrop-blur motion-safe:animate-[landing-content-enter_520ms_cubic-bezier(0.22,1,0.36,1)_400ms_both] sm:p-10 dark:border-white/10 dark:bg-white/[0.04]">
					<HugeiconsIcon
						icon={Shield01Icon}
						strokeWidth={1.2}
						className="pointer-events-none absolute -top-12 -right-12 size-72 text-[#6f2cd6]/[0.06] dark:text-white/[0.05]"
						aria-hidden
					/>

					<div className="relative flex items-start gap-4">
						<span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#6f2cd6] shadow-sm ring-1 ring-[#eadfff] dark:bg-white/10 dark:text-[#c4a2ff] dark:ring-white/10">
							<HugeiconsIcon icon={Shield01Icon} strokeWidth={2} className="size-6" aria-hidden />
						</span>
						<div className="min-w-0">
							<p className="text-xs font-semibold tracking-[0.18em] text-[#6f2cd6] uppercase dark:text-[#c4a2ff]">
								Security &amp; Trust
							</p>
							<h2 className="mt-1 text-2xl leading-tight font-bold tracking-tight text-slate-950 sm:text-[1.75rem] dark:text-white">
								Built for Secure Electronic Notarization
							</h2>
							<p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base dark:text-white/70">
								Every notarization runs on layered identity, session, and record controls.
							</p>
						</div>
					</div>

					<ul className="relative mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{securityCapabilities.map(capability => (
							<li
								key={capability.title}
								className="group rounded-2xl border border-[#eadfff] bg-white/90 p-5 shadow-[0_1px_2px_rgba(75,0,143,0.04)] transition-all hover:-translate-y-0.5 hover:border-[#c9a9ff] hover:shadow-md dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
							>
								<span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#efe3ff] text-[#6f2cd6] dark:bg-white/10 dark:text-[#c4a2ff]">
									<HugeiconsIcon
										icon={capability.icon}
										strokeWidth={2}
										className="size-5"
										aria-hidden
									/>
								</span>
								<p className="mt-4 text-sm font-bold text-slate-950 dark:text-white">
									{capability.title}
								</p>
								<p className="mt-1 text-sm leading-5 text-slate-600 dark:text-white/65">
									{capability.description}
								</p>
							</li>
						))}
					</ul>

					<div className="relative mt-6 rounded-2xl border border-[#eadfff] bg-white/85 p-6 shadow-sm backdrop-blur sm:mt-8 sm:p-8 dark:border-white/10 dark:bg-white/5">
						<div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
							<span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-[#efe3ff] text-[#4b008f] ring-4 ring-white dark:bg-white/10 dark:text-[#c4a2ff] dark:ring-white/10">
								<HugeiconsIcon icon={BankIcon} strokeWidth={2} className="size-9" aria-hidden />
							</span>
							<div className="min-w-0">
								<h2 className="text-xl leading-tight font-bold tracking-tight text-[#4b008f] sm:text-2xl dark:text-white">
									A Supreme Court-Accredited Electronic Notarization Facility
								</h2>
								<div className="mt-3 space-y-3 text-sm leading-6 text-slate-600 sm:text-base dark:text-white/70">
									<p>
										QLegal, operated by Quanby Solutions, Inc., is an accredited Electronic
										Notarization Facility for electronic notarization in the Philippines.
									</p>
									<p>
										The QLegal platform is designed to support commissioned Electronic Notaries
										Public and users in conducting electronic notarial transactions in accordance
										with the applicable Rules on Electronic Notarization and ENF Guidelines.
									</p>
								</div>
								<div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-0">
									<Link
										href={"/#compliance" as Route}
										className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6f2cd6] hover:text-[#4b008f] sm:border-r sm:border-[#eadfff] sm:pr-6 dark:hover:text-white dark:sm:border-white/10"
									>
										View Our Accreditation &amp; Compliance Information
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											strokeWidth={2}
											className="size-4"
											aria-hidden
										/>
									</Link>
									<a
										href="https://sc.judiciary.gov.ph/enotary-services/"
										target="_blank"
										rel="noopener noreferrer"
										className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6f2cd6] hover:text-[#4b008f] sm:pl-6 dark:hover:text-white"
									>
										View Supreme Court eNotarization Resources
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											strokeWidth={2}
											className="size-4"
											aria-hidden
										/>
									</a>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
