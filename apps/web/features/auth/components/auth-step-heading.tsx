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
		<div className="space-y-3 text-center lg:text-left">
			<p className="text-primary text-xs font-semibold tracking-[0.22em] uppercase">{badge}</p>
			<div className="space-y-1.5">
				<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
				<p className="text-muted-foreground text-sm leading-relaxed text-balance">{subtitle}</p>
			</div>
		</div>
	)
}
