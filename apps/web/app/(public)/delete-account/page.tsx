import type { Metadata, Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	DELETE_ACCOUNT,
	type DeleteAccountDataGroup,
} from "@/features/legal/lib/delete-account-content"

export const metadata: Metadata = {
	title: "Delete your QLegal account",
	description:
		"How to request deletion of your QLegal account and associated data, what Quanby Legal deletes, and what Philippine notarial law requires us to keep.",
	alternates: { canonical: "/delete-account" },
}

function DataGroup({ group }: { group: DeleteAccountDataGroup }) {
	return (
		<section className="border-border/70 rounded-xl border p-4 sm:p-5">
			<h2 className="text-foreground text-base font-semibold tracking-tight">{group.title}</h2>
			<p className="text-muted-foreground mt-1.5 text-sm leading-snug">{group.summary}</p>
			<ul className="text-muted-foreground mt-3 list-disc space-y-1.5 pl-5 text-sm leading-snug">
				{group.items.map(item => (
					<li key={item}>{item}</li>
				))}
			</ul>
		</section>
	)
}

export default function DeleteAccountPage() {
	return (
		<div className="bg-background min-h-screen">
			<header className="border-border/70 bg-background/90 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-12 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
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
						<Logo href={"/" as Route} text="NotarioPH" size="sm" />
					</div>
					<Link
						href={"/privacy-policy" as Route}
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 text-xs")}
					>
						Privacy Policy
					</Link>
				</div>
			</header>

			<main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
				<header className="border-border/60 space-y-2 border-b pb-5">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Updated {DELETE_ACCOUNT.effectiveDate}
					</p>
					<h1 className="text-foreground text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
						{DELETE_ACCOUNT.title}
					</h1>
				</header>

				<div className="mt-5 space-y-3">
					{DELETE_ACCOUNT.intro.map(paragraph => (
						<p
							key={paragraph.slice(0, 48)}
							className="text-muted-foreground text-sm leading-relaxed"
						>
							{paragraph}
						</p>
					))}
				</div>

				<h2 className="text-foreground mt-8 text-lg font-semibold tracking-tight">
					How to request deletion
				</h2>

				<div className="mt-4 space-y-5">
					{DELETE_ACCOUNT.routes.map(route => (
						<section key={route.title} className="border-border/70 rounded-xl border p-4 sm:p-5">
							<h3 className="text-foreground text-base font-semibold tracking-tight">
								{route.title}
							</h3>
							<p className="text-muted-foreground mt-1.5 text-sm leading-snug">{route.summary}</p>
							<ol className="mt-4 space-y-3">
								{route.steps.map((step, index) => (
									<li key={step.title} className="flex gap-3">
										<span
											aria-hidden
											className="bg-muted text-foreground mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
										>
											{index + 1}
										</span>
										<div className="min-w-0 space-y-0.5">
											<p className="text-foreground text-sm font-medium">{step.title}</p>
											<p className="text-muted-foreground text-sm leading-snug">{step.detail}</p>
										</div>
									</li>
								))}
							</ol>
						</section>
					))}
				</div>

				<h2 className="text-foreground mt-8 text-lg font-semibold tracking-tight">
					What happens next
				</h2>
				<ol className="text-muted-foreground mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-snug">
					{DELETE_ACCOUNT.timeline.map(item => (
						<li key={item.slice(0, 48)}>{item}</li>
					))}
				</ol>

				<div className="mt-8 space-y-5">
					<DataGroup group={DELETE_ACCOUNT.deleted} />
					<DataGroup group={DELETE_ACCOUNT.retained} />
				</div>

				<div className="mt-6 space-y-3">
					{DELETE_ACCOUNT.closing.map(paragraph => (
						<p
							key={paragraph.slice(0, 48)}
							className="text-muted-foreground text-sm leading-relaxed"
						>
							{paragraph}
						</p>
					))}
				</div>

				<footer className="border-border/60 text-muted-foreground mt-8 space-y-2 border-t pt-5 text-sm">
					<p>
						Questions about a deletion request? Contact our Data Protection Officer at{" "}
						<a
							href="mailto:dpo@quanbyit.com"
							className="text-primary underline underline-offset-2"
						>
							dpo@quanbyit.com
						</a>{" "}
						or support at{" "}
						<a
							href="mailto:support@quanbyit.com"
							className="text-primary underline underline-offset-2"
						>
							support@quanbyit.com
						</a>
						.
					</p>
					<p>
						See also our{" "}
						<Link
							href={"/privacy-policy" as Route}
							className="text-primary underline underline-offset-2"
						>
							Privacy Policy
						</Link>{" "}
						and{" "}
						<Link
							href={"/terms-of-use" as Route}
							className="text-primary underline underline-offset-2"
						>
							Terms of Use
						</Link>
						.
					</p>
				</footer>
			</main>
		</div>
	)
}
