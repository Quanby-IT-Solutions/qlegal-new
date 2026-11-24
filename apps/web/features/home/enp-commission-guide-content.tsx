import type { ReactNode } from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon, ArrowRight01Icon, ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	ENP_COMMISSION_GUIDE,
	type EnpGuideBullet,
	type EnpGuideCta,
	type EnpGuideRichPart,
} from "@/features/home/lib/enp-commission-guide-content"
import { env } from "@/env"

const appBase = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")

function isAppOriginHref(href: string) {
	return href === appBase || href.startsWith(`${appBase}/`)
}

function isExternalHref(href: string) {
	if (!(href.startsWith("http://") || href.startsWith("https://"))) return false
	return !isAppOriginHref(href)
}

function toInternalPath(href: string): string {
	if (isAppOriginHref(href)) {
		return href.slice(appBase.length) || "/"
	}
	return href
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

function InternalHref({ href, children }: { href: string; children: ReactNode }) {
	const path = toInternalPath(href)
	if (path.startsWith("#")) {
		return (
			<a href={path} className="text-primary font-medium underline-offset-2 hover:underline">
				{children}
			</a>
		)
	}
	return (
		<Link
			href={path as Route}
			className="text-primary font-medium underline-offset-2 hover:underline"
		>
			{children}
		</Link>
	)
}

function RichText({ parts }: { parts: EnpGuideRichPart[] }) {
	return (
		<>
			{parts.map((part, index) => {
				const key = `${part.text.slice(0, 24)}-${index}`
				const content = part.bold ? (
					<strong className="text-foreground font-semibold">{part.text}</strong>
				) : (
					part.text
				)

				if (part.route) {
					return (
						<InternalHref key={key} href={part.route}>
							{content}
						</InternalHref>
					)
				}
				if (part.href) {
					return (
						<ExternalHref key={key} href={part.href}>
							{content}
						</ExternalHref>
					)
				}
				return <span key={key}>{content}</span>
			})}
		</>
	)
}

function BulletItem({ bullet }: { bullet: EnpGuideBullet }) {
	if (bullet.linkLabel && bullet.href && bullet.text.includes(bullet.linkLabel)) {
		const [before, after] = bullet.text.split(bullet.linkLabel)
		return (
			<li>
				{before}
				{isExternalHref(bullet.href) ? (
					<ExternalHref href={bullet.href}>{bullet.linkLabel}</ExternalHref>
				) : (
					<InternalHref href={bullet.href}>{bullet.linkLabel}</InternalHref>
				)}
				{after}
			</li>
		)
	}
	return <li>{bullet.text}</li>
}

function GuideCtaButton({ action }: { action: EnpGuideCta }) {
	const external = isExternalHref(action.href)
	const className = cn(
		buttonVariants({ variant: action.variant, size: "lg" }),
		"w-full gap-2 sm:w-auto"
	)

	return (
		<div className="flex h-full flex-col gap-2">
			<p className="text-muted-foreground flex-1 text-justify text-sm leading-relaxed">
				{action.description}
			</p>
			{external ? (
				<a href={action.href} target="_blank" rel="noopener noreferrer" className={className}>
					{action.label}
					<HugeiconsIcon icon={ExternalLink} className="size-4" strokeWidth={2} />
				</a>
			) : (
				<Link href={toInternalPath(action.href) as Route} className={className}>
					{action.label}
				</Link>
			)}
		</div>
	)
}

function JourneyLink({
	label,
	href,
	external,
}: {
	label: string
	href: string
	external?: boolean
}) {
	const className =
		"text-primary hover:bg-primary/10 inline-flex items-center rounded-lg border border-transparent px-2.5 py-1.5 text-sm font-semibold underline-offset-2 transition-colors hover:underline"

	if (external || isExternalHref(href)) {
		return (
			<a href={href} target="_blank" rel="noopener noreferrer" className={className}>
				{label}
				<HugeiconsIcon icon={ExternalLink} className="ml-1 size-3.5" strokeWidth={2} />
			</a>
		)
	}
	if (href.startsWith("#")) {
		return (
			<a href={href} className={className}>
				{label}
			</a>
		)
	}
	return (
		<Link href={toInternalPath(href) as Route} className={className}>
			{label}
		</Link>
	)
}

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
						<Logo href={"/" as Route} text={brand.name} size="sm" />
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
					<p className="text-foreground/70 mb-2 text-[0.6875rem] font-semibold tracking-wide uppercase">
						On this page
					</p>
					<nav className="border-border/70 max-h-[70vh] space-y-0.5 overflow-y-auto rounded-xl border p-2 text-sm">
						{guide.steps.map(step => (
							<a
								key={step.id}
								href={`#${step.id}`}
								className="text-foreground hover:bg-muted hover:text-primary block rounded-md px-2.5 py-1.5 text-sm leading-snug font-medium transition-colors"
							>
								{step.title.replace(/^Step \d+ —\s*/, "").replace(/^After you submit —\s*/, "")}
							</a>
						))}
						<a
							href="#journey"
							className="text-foreground hover:bg-muted hover:text-primary block rounded-md px-2.5 py-1.5 text-sm leading-snug font-medium transition-colors"
						>
							{guide.journey.title}
						</a>
					</nav>
				</aside>

				<article className="min-w-0 space-y-10">
					<header className="space-y-4">
						<p className="text-primary border-primary/20 bg-primary/10 inline-flex rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase">
							{guide.badge}
						</p>
						<h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
							{guide.title}
						</h1>
						<p className="text-muted-foreground text-justify text-base leading-relaxed sm:text-lg">
							{guide.subtitle}
						</p>
					</header>

					<section className="space-y-8">
						{guide.steps.map((step, index) => (
							<div
								key={step.id}
								id={step.id}
								className="border-border/70 scroll-mt-24 space-y-3 border-l-2 pl-4 sm:pl-5"
							>
								<div className="flex items-baseline gap-3">
									<span className="text-primary text-sm font-semibold tabular-nums">
										{String(index + 1).padStart(2, "0")}
									</span>
									<h2 className="text-lg font-semibold tracking-tight sm:text-xl">{step.title}</h2>
								</div>
								{step.paragraphs.map((parts, paragraphIndex) => (
									<p
										key={`${step.id}-p-${paragraphIndex}`}
										className="text-muted-foreground text-justify text-sm leading-relaxed"
									>
										<RichText parts={parts} />
									</p>
								))}
								{step.bulletsTitle ? (
									<p className="text-foreground text-sm font-medium">{step.bulletsTitle}</p>
								) : null}
								{step.bullets ? (
									<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-justify text-sm leading-relaxed">
										{step.bullets.map(bullet => (
											<BulletItem key={bullet.text} bullet={bullet} />
										))}
									</ul>
								) : null}
								{step.links && step.links.length > 0 ? (
									<div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
										{step.links.map(link =>
											isExternalHref(link.href) ? (
												<ExternalHref key={link.href} href={link.href}>
													{link.label}
												</ExternalHref>
											) : (
												<InternalHref key={link.href} href={link.href}>
													{link.label}
												</InternalHref>
											)
										)}
									</div>
								) : null}
								{step.note ? (
									<p className="bg-muted/50 text-muted-foreground rounded-lg px-3 py-2 text-justify text-sm leading-relaxed">
										{step.note}
									</p>
								) : null}
							</div>
						))}
					</section>

					<section
						id="journey"
						className="border-border/70 scroll-mt-24 space-y-5 rounded-2xl border p-5 sm:p-6"
					>
						<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
							{guide.journey.title}
						</h2>
						<ol className="flex flex-wrap items-center gap-x-1 gap-y-2">
							{guide.journey.steps.map((step, index) => (
								<li key={step.label} className="flex items-center gap-1">
									{index > 0 ? (
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											className="text-muted-foreground size-4 shrink-0"
											strokeWidth={2}
											aria-hidden
										/>
									) : null}
									<JourneyLink
										label={step.label}
										href={step.href}
										external={"external" in step ? step.external : undefined}
									/>
								</li>
							))}
						</ol>
					</section>

					<section
						id="get-started"
						className="border-primary/20 from-primary/8 to-background scroll-mt-24 space-y-6 rounded-2xl border bg-linear-to-br px-5 py-6 sm:px-8 sm:py-8"
					>
						<div className="space-y-2">
							<h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
								{guide.cta.title}
							</h2>
							<p className="text-muted-foreground text-justify text-sm leading-relaxed sm:text-base">
								{guide.cta.subtitle}
							</p>
						</div>
						<div className="grid items-stretch gap-6 sm:grid-cols-3">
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
