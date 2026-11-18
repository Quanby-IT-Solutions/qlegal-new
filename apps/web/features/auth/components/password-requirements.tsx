"use client"

import { CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { PASSWORD_REQUIREMENTS } from "@repo/auth/password-policy"

import { cn } from "@/core/lib/utils"

interface PasswordRequirementsProps {
	password: string
	id?: string
	/** Highlights unmet rules as errors (e.g. after a rejected submit). */
	invalid?: boolean
	className?: string
}

export function PasswordRequirements({
	password,
	id,
	invalid = false,
	className,
}: PasswordRequirementsProps) {
	const metCount = PASSWORD_REQUIREMENTS.filter(requirement => requirement.test(password)).length

	return (
		<div id={id} className={cn("space-y-1.5", className)}>
			<p className="sr-only" aria-live="polite">
				{metCount} of {PASSWORD_REQUIREMENTS.length} password requirements met
			</p>
			<ul className="grid gap-x-3 gap-y-1 sm:grid-cols-2">
				{PASSWORD_REQUIREMENTS.map(requirement => {
					const met = requirement.test(password)
					return (
						<li
							key={requirement.id}
							className={cn(
								"flex items-center gap-1.5 text-xs transition-colors",
								met
									? "text-emerald-700 dark:text-emerald-300"
									: invalid
										? "text-red-700 dark:text-red-300"
										: "text-muted-foreground"
							)}
						>
							<HugeiconsIcon
								icon={met ? CheckmarkCircle02Icon : CircleIcon}
								strokeWidth={2}
								className="size-3.5 shrink-0"
								aria-hidden
							/>
							<span>
								{requirement.label}
								<span className="sr-only">{met ? " (met)" : " (missing)"}</span>
							</span>
						</li>
					)
				})}
			</ul>
		</div>
	)
}
