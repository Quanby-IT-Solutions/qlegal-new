import type { Route } from "next"
import Link from "next/link"
import {
	CheckmarkCircle02Icon,
	DocumentValidationIcon,
	Shield01Icon,
	UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import { TrackedLandingLink } from "@/features/home/components/tracked-landing-link"

type AdsLandingVariant = "individual" | "business"

type AdsLandingContent = {
	eyebrow: string
	title: string
	subtitle: string
	primary: string
	secondary: string
	secondaryHref: Route
	secondaryAction?: Parameters<typeof TrackedLandingLink>[0]["action"]
	proof: string[]
	steps: [string, string][]
	useCasesHeading: string
	useCasesIntro: string
	useCases: string[]
	requirementsHeading: string
	requirementsIntro: string
	requirements: string[]
	faqs: [string, string][]
}

const landingContent = {
	individual: {
		eyebrow: "Online notarization Philippines",
		title: "Online Notarization in the Philippines",
		subtitle: `Start a secure electronic notarization workflow with identity verification, document signing, and sealed records through ${brand.name}.`,
		primary: "Start notarization",
		secondary: "Talk to sales",
		secondaryHref: "/talk-to-sales" as Route,
		secondaryAction: "business_sales_click" as const,
		proof: [
			`Supreme Court-accredited ${brand.accreditedFacility} ENF`,
			"Identity verification for each notarization session",
			"IEN and REN workflows supported",
			"Encrypted, tamper-evident notarial records",
		],
		steps: [
			["Upload your document", "Begin with the file that needs notarization."],
			["Verify your identity", "Complete secure identity and session checks."],
			["Join the notarization session", "Proceed through IEN or REN steps as applicable."],
			["Receive secured records", "Keep notarized documents and records in one platform."],
		],
		useCasesHeading: `Documents and workflows ${brand.name} can support`,
		useCasesIntro:
			"For people who already know they need a document notarized and want to confirm that the online process fits.",
		useCases: [
			"Affidavits and declarations",
			"Business authorizations",
			"Client-facing legal documents",
			"Remote document execution workflows",
		],
		requirementsHeading: "What to prepare before starting",
		requirementsIntro:
			"Gather these before you start so you know what happens after you choose to begin.",
		requirements: [
			"A readable copy of the document for review",
			"A valid identity document for verification",
			"A stable internet connection for the session",
			"Access to the email or phone number used for account setup",
		],
		faqs: [
			[
				"What is online notarization?",
				"Online notarization lets qualified users complete supported notarial workflows through a secure digital process with identity verification, signing, and electronic records.",
			],
			[
				`Is ${brand.name} for the Philippines?`,
				`Yes. ${brand.shortName} provides electronic notarization workflows in the Philippines using Supreme Court-accredited ENF infrastructure.`,
			],
			[
				"Can businesses use this too?",
				`Yes. Businesses can use ${brand.name} for repeat notarization workflows, team access, records, and integration planning.`,
			],
			[
				"How do I start?",
				"Choose Start notarization, upload the document, and follow the guided steps for account setup, identity verification, and the applicable notarization workflow.",
			],
		],
	},
	business: {
		eyebrow: "Enterprise electronic notarization",
		title: "Electronic Notarization for Philippine Businesses",
		subtitle:
			"Give legal, finance, HR, real estate, and operations teams a secure way to manage notarization workflows, identity checks, signing, records, and compliance.",
		primary: "Talk to sales",
		secondary: "View client notarization",
		secondaryHref: "/online-notarization-philippines" as Route,
		proof: [
			"Centralized workflows for business teams",
			"Verified identity in every session",
			"Secured records and compliance visibility",
			"Support for enterprise rollout and integrations",
		],
		steps: [
			["Scope the workflow", "Map teams, document types, users, and required approvals."],
			["Configure access", "Set up roles for business users, clients, and ENP workflows."],
			["Run secure sessions", "Use identity checks, signing, and audit-ready records."],
			["Scale with support", "Plan volume, integrations, reporting, and compliance operations."],
		],
		useCasesHeading: "Built for repeat business notarization needs",
		useCasesIntro: `${brand.name} helps teams that need a consistent way to move documents from intake to verified session, signing, records, and compliance review.`,
		useCases: [
			"Enterprise legal document execution",
			"Real estate and lending document workflows",
			"HR and corporate authorizations",
			"Multi-branch or partner notarization operations",
		],
		requirementsHeading: "What sales can help scope",
		requirementsIntro:
			"Have workflow volume, responsible teams, required controls, and integration needs ready so sales can scope the rollout with you.",
		requirements: [
			"Expected monthly notarization volume",
			"Document types and approval paths",
			"User roles for staff, clients, and notarial workflows",
			"Reporting, audit, and integration requirements",
		],
		faqs: [
			[
				"Who is this business page for?",
				"It is for organizations that need repeat electronic notarization workflows, operational controls, and a sales conversation before rollout.",
			],
			[
				`Can ${brand.name} support integrations?`,
				`${brand.shortName} offers API and integration support alongside notarization workflows, records, and compliance operations. Sales helps scope what your organization needs.`,
			],
			[
				"What happens after we contact sales?",
				`The ${brand.name} team can review your workflow, confirm business requirements, discuss rollout options, and guide the next step for your organization.`,
			],
		],
	},
} satisfies Record<AdsLandingVariant, AdsLandingContent>

function Header() {
	return (
		<header className="border-border/70 bg-background/90 sticky top-0 z-30 border-b backdrop-blur-md">
			<div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
				<Logo href={"/" as Route} text={brand.name} size="sm" />
				<div className="flex items-center gap-2">
					<Link
						href={"/enp-commission-application" as Route}
						className={cn(
							buttonVariants({ variant: "ghost", size: "sm" }),
							"hidden sm:inline-flex"
						)}
					>
						Apply as ENP
					</Link>
					<ThemeSwitcher />
				</div>
			</div>
		</header>
	)
}

export function SeoAdsLandingContent({ variant }: { variant: AdsLandingVariant }) {
	const content: AdsLandingContent = landingContent[variant]
	const isBusiness = variant === "business"

	return (
		<div className="bg-background min-h-screen">
			<Header />
			<main>
				<section className="sm:py-18 relative isolate overflow-hidden px-4 py-14 sm:px-6 lg:px-8">
					<div className="bg-size-[24px_24px] absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)]" />
					<div className="from-primary/8 via-background bg-linear-to-br to-[rgb(215,25,32)]/8 absolute inset-0" />
					<div className="relative mx-auto grid max-w-7xl gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)] lg:items-center">
						<div className="max-w-3xl">
							<p className="text-primary border-primary/20 bg-primary/10 inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide">
								{content.eyebrow}
							</p>
							<h1 className="mt-5 text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
								{content.title}
							</h1>
							<p className="text-muted-foreground mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
								{content.subtitle}
							</p>
							<div className="mt-8 flex flex-col gap-3 sm:flex-row">
								{isBusiness ? (
									<TrackedLandingLink
										href={"/talk-to-sales" as Route}
										action="business_sales_click"
										className={cn(buttonVariants({ size: "lg" }), "h-12 px-7")}
									>
										{content.primary}
									</TrackedLandingLink>
								) : (
									<LandingNotarizeButton className="h-12 px-7">
										{content.primary}
									</LandingNotarizeButton>
								)}
								{content.secondaryAction ? (
									<TrackedLandingLink
										href={content.secondaryHref}
										action={content.secondaryAction}
										className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-7")}
									>
										{content.secondary}
									</TrackedLandingLink>
								) : (
									<Link
										href={content.secondaryHref}
										className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-7")}
									>
										{content.secondary}
									</Link>
								)}
							</div>
						</div>

						<div className="border-border/70 bg-background/80 rounded-2xl border p-5 shadow-sm backdrop-blur">
							<div className="flex items-center gap-3">
								<span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-full">
									<HugeiconsIcon icon={Shield01Icon} strokeWidth={1.8} className="size-5" />
								</span>
								<div>
									<p className="text-sm font-semibold">Trust framework</p>
									<p className="text-muted-foreground text-sm">
										Built for regulated legal workflows.
									</p>
								</div>
							</div>
							<ul className="mt-5 space-y-3">
								{content.proof.map(item => (
									<li key={item} className="flex gap-2.5 text-sm leading-relaxed">
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											strokeWidth={2}
											className="mt-0.5 size-4 shrink-0 text-emerald-600"
										/>
										<span>{item}</span>
									</li>
								))}
							</ul>
						</div>
					</div>
				</section>

				<section className="px-4 py-14 sm:px-6 lg:px-8">
					<div className="mx-auto max-w-7xl">
						<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
							{content.steps.map(([title, text], index) => (
								<div key={title} className="border-border/70 rounded-xl border p-5">
									<p className="text-primary text-sm font-semibold tabular-nums">
										{String(index + 1).padStart(2, "0")}
									</p>
									<h2 className="mt-3 text-lg font-semibold">{title}</h2>
									<p className="text-muted-foreground mt-2 text-sm leading-relaxed">{text}</p>
								</div>
							))}
						</div>

						<div className="mt-12 grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
							<div>
								<p className="text-primary text-sm font-semibold uppercase tracking-wide">
									Common use cases
								</p>
								<h2 className="mt-3 text-3xl font-semibold tracking-tight">
									{content.useCasesHeading}
								</h2>
								<p className="text-muted-foreground mt-3 text-sm leading-relaxed">
									{content.useCasesIntro}
								</p>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								{content.useCases.map(item => (
									<div
										key={item}
										className="bg-muted/40 flex items-start gap-3 rounded-xl border border-transparent p-4"
									>
										<HugeiconsIcon
											icon={DocumentValidationIcon}
											strokeWidth={1.8}
											className="text-primary mt-0.5 size-5 shrink-0"
										/>
										<p className="text-sm font-medium">{item}</p>
									</div>
								))}
							</div>
						</div>
					</div>
				</section>

				<section className="px-4 pb-14 sm:px-6 lg:px-8">
					<div className="border-border/70 bg-background mx-auto grid max-w-7xl gap-8 rounded-2xl border p-6 sm:p-8 lg:grid-cols-[0.85fr_1.15fr]">
						<div>
							<p className="text-primary text-sm font-semibold uppercase tracking-wide">
								Before you continue
							</p>
							<h2 className="mt-3 text-3xl font-semibold tracking-tight">
								{content.requirementsHeading}
							</h2>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed">
								{content.requirementsIntro}
							</p>
						</div>
						<ul className="grid gap-3 sm:grid-cols-2">
							{content.requirements.map(item => (
								<li key={item} className="flex items-start gap-3 text-sm leading-relaxed">
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										strokeWidth={2}
										className="mt-0.5 size-4 shrink-0 text-emerald-600"
									/>
									<span>{item}</span>
								</li>
							))}
						</ul>
					</div>
				</section>

				<section className="bg-muted/35 px-4 py-14 sm:px-6 lg:px-8">
					<div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[0.8fr_1.2fr]">
						<div>
							<p className="text-primary text-sm font-semibold uppercase tracking-wide">
								Questions before you start
							</p>
							<h2 className="mt-3 text-3xl font-semibold tracking-tight">
								{isBusiness
									? "Quick answers for organizations."
									: "Quick answers before you start."}
							</h2>
						</div>
						<div className="space-y-3">
							{content.faqs.map(([question, answer]) => (
								<div key={question} className="bg-background rounded-xl border p-5">
									<h3 className="flex items-start gap-2 text-base font-semibold">
										<HugeiconsIcon
											icon={UserCheck01Icon}
											strokeWidth={1.8}
											className="text-primary mt-0.5 size-4 shrink-0"
										/>
										{question}
									</h3>
									<p className="text-muted-foreground mt-2 text-sm leading-relaxed">{answer}</p>
								</div>
							))}
						</div>
					</div>
				</section>
			</main>
		</div>
	)
}
