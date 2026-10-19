import type { ReactElement, ReactNode } from "react"
import * as React from "react"

import { FieldError } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"

import { NotarialFieldLabel } from "./notarial-field-label"

export function NotarialCredentialField({
	htmlFor,
	label,
	sample,
	error,
	children,
	className,
	required = false,
}: {
	htmlFor: string
	label: string
	sample: string
	error?: string
	required?: boolean
	children: ReactNode
	className?: string
}) {
	const field = React.isValidElement(children)
		? React.cloneElement(children as ReactElement<{ "aria-invalid"?: boolean }>, {
				"aria-invalid": error ? true : undefined,
			})
		: children

	return (
		<div className={cn("space-y-1.5", className)}>
			<NotarialFieldLabel htmlFor={htmlFor} label={label} sample={sample} required={required} />
			<div
				className={cn(
					"[&_[data-slot=input]]:transition-colors [&_[data-slot=textarea]]:transition-colors",
					error &&
						"[&_[data-slot=input]]:border-destructive [&_[data-slot=textarea]]:border-destructive"
				)}
			>
				{field}
			</div>
			{error ? <FieldError className="text-xs">{error}</FieldError> : null}
		</div>
	)
}
