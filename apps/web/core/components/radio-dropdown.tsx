"use client"

import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { cn } from "@/core/lib/utils"

export interface RadioDropdownOption {
	value: string
	label: string
}

interface RadioDropdownProps {
	"value": string
	"onValueChange": (value: string) => void
	"options": readonly RadioDropdownOption[]
	"menuLabel": string
	"triggerLabel": string
	"aria-label"?: string
	"className"?: string
	"triggerClassName"?: string
	"contentClassName"?: string
	"disabled"?: boolean
}

export function RadioDropdown({
	value,
	onValueChange,
	options,
	menuLabel,
	triggerLabel,
	"aria-label": ariaLabel,
	className,
	triggerClassName,
	contentClassName,
	disabled,
}: RadioDropdownProps) {
	return (
		<div className={cn("min-w-0", className)}>
			<DropdownMenu>
				<DropdownMenuTrigger
					disabled={disabled}
					render={
						<Button
							type="button"
							variant="outline"
							aria-label={ariaLabel ?? menuLabel}
							className={cn("h-9 w-full justify-between gap-2 font-normal", triggerClassName)}
						/>
					}
				>
					<span className="truncate">{triggerLabel}</span>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						className="text-muted-foreground size-4 shrink-0"
						strokeWidth={2}
					/>
				</DropdownMenuTrigger>
				<DropdownMenuContent className={cn("min-w-56", contentClassName)}>
					<DropdownMenuGroup>
						<DropdownMenuLabel>{menuLabel}</DropdownMenuLabel>
						<DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
							{options.map(option => (
								<DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
									{option.label}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	)
}
