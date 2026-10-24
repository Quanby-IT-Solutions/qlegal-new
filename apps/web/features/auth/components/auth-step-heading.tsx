"use client"

import * as React from "react"

interface AuthStepHeadingProps {
	badge: string
	title: React.ReactNode
	subtitle: string
}

/**
 * Heading block used on auth-flow pages (MFA, email verification) — matches
 * the typography rhythm of the login/register screen so all auth steps look
 * like one product surface.
 */
export function AuthStepHeading({ badge, title, subtitle }: AuthStepHeadingProps) {
	return (
		<div className="space-y-1.5 text-left sm:space-y-2">
			<span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--background)]/60 px-2 py-0.5 font-mono text-[0.625rem] tracking-wide text-[var(--muted-foreground)] uppercase backdrop-blur sm:text-[0.6875rem]">
				<span
					className="inline-flex size-1.5 animate-pulse rounded-full bg-[#f3b11c]"
					aria-hidden="true"
				/>
				{badge}
			</span>
			<div className="space-y-1">
				<h1 className="font-poppins text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl [@media(min-height:800px)]:sm:text-[1.7rem]">
					{title}
				</h1>
				<p className="font-montserrat text-xs leading-relaxed text-pretty text-[var(--muted-foreground)] sm:text-sm">
					{subtitle}
				</p>
			</div>
		</div>
	)
}
