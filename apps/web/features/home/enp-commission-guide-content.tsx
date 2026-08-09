import type { ReactNode } from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon, ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	ENP_COMMISSION_GUIDE,
	type EnpGuideCta,
} from "@/features/home/lib/enp-commission-guide-content"

function sectionId(title: string) {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
}

function ExternalHref({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="text-primary inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
		>
			{children}
			<HugeiconsIcon icon={ExternalLink} className="size-3.5 shrink-0" strokeWidth={2} />
		</a>
	)
}

function GuideCtaButton({ action }: { action: EnpGuideCta }) {
	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-sm">{action.description}</p>
			<Link
				href={action.href as Route}
				className={cn(buttonVariants({ variant: action.variant, size: "lg" }), "w-full sm:w-auto")}
			>
				{action.label}
			</Link>
		</div>
	)
}

const toc = [
	ENP_COMMISSION_GUIDE.whoCanApply.title,
	ENP_COMMISSION_GUIDE.whatYouWillNeed.title,
	ENP_COMMISSION_GUIDE.processTitle,
	...ENP_COMMISSION_GUIDE.steps.map(step => step.title),
	ENP_COMMISSION_GUIDE.whatQLegalProvides.title,
	ENP_COMMISSION_GUIDE.cta.title,
]

export function EnpCommissionGuideContent() {
	const guide = ENP_COMMISSION_GUIDE

	return (
		<div className="bg-background min-h-screen">
			<header className="border-border/70 bg-background/90 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
					<div className="flex min-w-0 items-center gap-3">
						<Link
							href={"/" as Route}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"text-muted-foreground h-8 gap-1.5 px-2"
							)}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={1.75} />
							<span className="sr-only sm:not-sr-only">Home</span>
						</Link>
						<Logo href={"/" as Route} text="Quanby Legal" size="sm" />
					</div>
					<div className="flex items-center gap-2">
						<Link
							href={"/register" as Route}
							className={cn(buttonVariants({ size: "sm" }), "h-8 text-xs font-semibold")}
						>
							Start enrollment
						</Link>
						<ThemeSwitcher />
					</div>
				</div>
			</header>

			<div className="from-primary/6 via-background pointer-events-none absolute inset-x-0 top-14 h-72 bg-linear-to-b to-transparent" />

			<div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:px-8">
				<aside className="lg:sticky lg:top-20 lg:self-start">
					<p className="text-foreground/70 mb-2 text-[11px] font-semibold tracking-wide uppercase">
						On this page
					</p>
					<nav className="border-border/70 max-h-[70vh] space-y-0.5 overflow-y-auto rounded-xl border p-2 text-sm">
						{toc.map(title => (
							<a
								key={title}
								href={`#${sectionId(title)}`}
								className="text-foreground hover:bg-muted hover:text-primary block rounded-md px-2.5 py-1.5 text-sm leading-snug font-medium transition-colors"
							>
								{title.replace(/^Step \d+:\s*/, "")}
							</a>
						))}
					</nav>
				</aside>

				<article className="min-w-0 space-y-10">
					<header className="space-y-4">
						<p className="text-primary border-primary/20 bg-primary/10 inline-flex rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase">
							ENP commission guide
						</p>
						<h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
							{guide.title}
						</h1>
						<p className="text-muted-foreground text-base leading-relaxed sm:text-lg">
							{guide.subtitle}
						</p>
						<div className="text-muted-foreground space-y-3 text-sm leading-relaxed sm:text-[0.95rem]">
							{guide.intro.map(paragraph => (
								<p key={paragraph.slice(0, 48)}>{paragraph}</p>
							))}
						</div>
					</header>

					<section id={sectionId(guide.whoCanApply.title)} className="scroll-mt-24 space-y-4">
						<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
							{guide.whoCanApply.title}
						</h2>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{guide.whoCanApply.intro}{" "}
							<ExternalHref href={guide.whoCanApply.journeyHref}>
								Supreme Court ENP journey
							</ExternalHref>
						</p>
						<p className="text-sm font-medium">{guide.whoCanApply.qualificationsIntro}</p>
						<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
							{guide.whoCanApply.qualifications.map(item => (
								<li key={item}>{item}</li>
							))}
						</ul>
						<p className="border-primary/20 bg-primary/5 text-foreground rounded-xl border px-4 py-3 text-sm leading-relaxed">
							<strong className="font-semibold">Important: </strong>
							{guide.whoCanApply.important}
						</p>
					</section>

					<section id={sectionId(guide.whatYouWillNeed.title)} className="scroll-mt-24 space-y-4">
						<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
							{guide.whatYouWillNeed.title}
						</h2>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{guide.whatYouWillNeed.intro}
						</p>
						<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
							{guide.whatYouWillNeed.requirements.map(item => (
								<li key={item}>
									{item.includes("QLegal onboarding") ? (
										<>
											Electronic Facility Provider Certification through{" "}
											<Link
												href={"/register" as Route}
												className="text-primary font-medium underline-offset-2 hover:underline"
											>
												QLegal enrollment
											</Link>
											.
										</>
									) : (
										item
									)}
								</li>
							))}
						</ul>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{guide.whatYouWillNeed.assistance}
						</p>
					</section>

					<section id={sectionId(guide.processTitle)} className="scroll-mt-24 space-y-8">
						<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
							{guide.processTitle}
						</h2>

						{guide.steps.map((step, index) => (
							<div
								key={step.title}
								id={sectionId(step.title)}
								className="border-border/70 scroll-mt-24 space-y-3 border-l-2 pl-4 sm:pl-5"
							>
								<div className="flex items-baseline gap-3">
									<span className="text-primary text-sm font-semibold tabular-nums">
										{String(index + 1).padStart(2, "0")}
									</span>
									<h3 className="text-lg font-semibold tracking-tight">{step.title}</h3>
								</div>
								{step.paragraphs.map(paragraph => (
									<p
										key={paragraph.slice(0, 48)}
										className="text-muted-foreground text-sm leading-relaxed"
									>
										{paragraph}
									</p>
								))}
								{step.bullets ? (
									<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
										{step.bullets.map(item => (
											<li key={item}>{item}</li>
										))}
									</ul>
								) : null}
								{step.links && step.links.length > 0 ? (
									<div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
										{step.links.map(link => (
											<ExternalHref key={link.href} href={link.href}>
												{link.label}
											</ExternalHref>
										))}
									</div>
								) : null}
								{step.note ? (
									<p className="bg-muted/50 text-muted-foreground rounded-lg px-3 py-2 text-sm leading-relaxed">
										{step.note}
									</p>
								) : null}
							</div>
						))}

						<div className="border-border/70 space-y-3 rounded-xl border p-4 sm:p-5">
							<h3 className="text-base font-semibold">{guide.ienRen.title}</h3>
							<p className="text-muted-foreground text-sm leading-relaxed">
								{guide.ienRen.support}
							</p>
							<ul className="space-y-2 text-sm leading-relaxed">
								{guide.ienRen.items.map(item => (
									<li key={item.label}>
										<strong className="text-foreground font-semibold">{item.label}</strong>
										<span className="text-muted-foreground"> — {item.text}</span>
									</li>
								))}
							</ul>
						</div>
					</section>

					<section
						id={sectionId(guide.whatQLegalProvides.title)}
						className="scroll-mt-24 space-y-4"
					>
						<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
							{guide.whatQLegalProvides.title}
						</h2>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{guide.whatQLegalProvides.intro}
						</p>
						<p className="text-sm font-medium">{guide.whatQLegalProvides.capabilitiesIntro}</p>
						<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
							{guide.whatQLegalProvides.capabilities.map(item => (
								<li key={item}>{item}</li>
							))}
						</ul>
						<p className="bg-muted/50 text-muted-foreground rounded-lg px-3 py-2 text-sm leading-relaxed">
							{guide.whatQLegalProvides.note}
						</p>
					</section>

					<section
						id={sectionId(guide.cta.title)}
						className="border-primary/20 from-primary/8 to-background scroll-mt-24 space-y-6 rounded-2xl border bg-linear-to-br px-5 py-6 sm:px-8 sm:py-8"
					>
						<div className="space-y-2">
							<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
								{guide.cta.title}
							</h2>
							<p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
								{guide.cta.subtitle}
							</p>
						</div>
						<div className="grid gap-6 sm:grid-cols-3">
							{guide.cta.actions.map(action => (
								<GuideCtaButton key={action.label} action={action} />
							))}
						</div>
					</section>
				</article>
			</div>
		</div>
	)
}
