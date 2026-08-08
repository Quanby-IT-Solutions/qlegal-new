import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { LegalPolicyDocument } from "@/features/legal/lib/terms-of-use-content"

interface LegalPolicyPageProps {
	document: LegalPolicyDocument
	relatedHref: Route
	relatedLabel: string
}

function PolicyBullets({ items }: { items: string[] }) {
	return (
		<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
			{items.map(item => (
				<li key={item}>{item}</li>
			))}
		</ul>
	)
}

export function LegalPolicyPage({ document, relatedHref, relatedLabel }: LegalPolicyPageProps) {
	return (
		<div className="bg-background min-h-screen">
			<header className="border-border/70 bg-background/90 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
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
							href={relatedHref}
							className={cn(
								buttonVariants({ variant: "outline", size: "sm" }),
								"h-8 text-xs"
							)}
						>
							{relatedLabel}
						</Link>
						<ThemeSwitcher />
					</div>
				</div>
			</header>

			<article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
				<header className="border-border/60 space-y-3 border-b pb-8">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Effective {document.effectiveDate}
					</p>
					<h1 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
						{document.title}
					</h1>
				</header>

				<div className="mt-8 space-y-6">
					{document.intro.map(paragraph => (
						<p
							key={paragraph.slice(0, 48)}
							className="text-muted-foreground text-sm leading-relaxed sm:text-[15px]"
						>
							{paragraph}
						</p>
					))}
				</div>

				<div className="mt-12 space-y-12">
					{document.sections.map(section => (
						<section key={section.title} className="space-y-4">
							<h2 className="text-foreground text-lg font-semibold tracking-tight sm:text-xl">
								{section.title}
							</h2>
							{section.paragraphs?.map(paragraph => (
								<p
									key={paragraph.slice(0, 48)}
									className="text-muted-foreground text-sm leading-relaxed sm:text-[15px]"
								>
									{paragraph}
								</p>
							))}
							{section.bullets ? <PolicyBullets items={section.bullets} /> : null}
							{section.subsections?.map(subsection => (
								<div key={subsection.title} className="space-y-3 pt-2">
									<h3 className="text-foreground text-sm font-semibold sm:text-base">
										{subsection.title}
									</h3>
									{subsection.paragraphs?.map(paragraph => (
										<p
											key={paragraph.slice(0, 48)}
											className="text-muted-foreground text-sm leading-relaxed sm:text-[15px]"
										>
											{paragraph}
										</p>
									))}
									{subsection.bullets ? <PolicyBullets items={subsection.bullets} /> : null}
								</div>
							))}
						</section>
					))}
				</div>

				<footer className="border-border/60 text-muted-foreground mt-14 space-y-3 border-t pt-8 text-sm">
					<p>
						Questions? Contact{" "}
						<a
							href="mailto:support@quanbyit.com"
							className="text-primary underline underline-offset-2"
						>
							support@quanbyit.com
						</a>{" "}
						or our Data Protection Officer at{" "}
						<a
							href="mailto:dpo@quanbyit.com"
							className="text-primary underline underline-offset-2"
						>
							dpo@quanbyit.com
						</a>
						.
					</p>
					<p>
						Also see our{" "}
						<Link href={relatedHref} className="text-primary underline underline-offset-2">
							{relatedLabel}
						</Link>
						.
					</p>
				</footer>
			</article>
		</div>
	)
}
