"use client"

import { useState } from "react"
import { Building06Icon, CheckmarkCircle02Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"

import {
	REGISTER_ACCOUNT_TYPE_COPY,
	type RegisterAccountType,
} from "../lib/register-account-type"

const ICONS = {
	basic: UserIcon,
	enterprise: Building06Icon,
} as const

interface RegisterAccountTypeChooserProps {
	onSelect: (type: RegisterAccountType) => void
	className?: string
}

export function RegisterAccountTypeChooser({ onSelect, className }: RegisterAccountTypeChooserProps) {
	const [detailType, setDetailType] = useState<RegisterAccountType | null>(null)
	const detail = detailType ? REGISTER_ACCOUNT_TYPE_COPY[detailType] : null

	return (
		<div className={cn("flex flex-col gap-3", className)} data-testid="register-account-type-chooser">
			<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
				Compare plans, then continue.
			</p>

			<div className="grid gap-3">
				{(Object.values(REGISTER_ACCOUNT_TYPE_COPY) as Array<
					(typeof REGISTER_ACCOUNT_TYPE_COPY)[RegisterAccountType]
				>).map(option => (
					<button
						key={option.id}
						type="button"
						data-testid={`register-account-type-${option.id}`}
						onClick={() => setDetailType(option.id)}
						className={cn(
							"border-border/80 bg-background hover:bg-muted/50 dark:border-white/12 dark:bg-[#0a1a3d] dark:hover:bg-[#12244f]",
							"flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors"
						)}
					>
						<span className="bg-muted text-foreground dark:bg-white/10 mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md">
							<HugeiconsIcon icon={ICONS[option.id]} strokeWidth={2} className="size-4.5" />
						</span>
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex flex-wrap items-center gap-2">
								<p className="text-foreground text-sm font-semibold">{option.title}</p>
								{option.badge ? (
									<span className="bg-primary/10 text-primary dark:bg-primary/20 rounded-md px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
										{option.badge}
									</span>
								) : null}
							</div>
							<p className="text-foreground/80 text-xs font-medium dark:text-white/75">
								{option.tagline}
							</p>
							<p className="text-muted-foreground text-xs leading-relaxed dark:text-white/55">
								{option.summary}
							</p>
							<p className="text-foreground/85 text-xs leading-snug font-medium dark:text-white/70">
								Best for: {option.bestFor}
							</p>
							<span className="text-primary dark:text-[#5b8dff] pt-1 text-xs font-medium">
								View details →
							</span>
						</div>
					</button>
				))}
			</div>

			<p className="text-muted-foreground text-center text-xs dark:text-white/45">
				Already joining a firm? Use the invite link from your firm admin instead.
			</p>

			<Dialog
				open={detailType !== null}
				onOpenChange={open => {
					if (!open) setDetailType(null)
				}}
			>
				<DialogContent
					className={cn(
						"flex max-h-[min(92dvh,42rem)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
						"rounded-xl sm:rounded-2xl"
					)}
					data-testid="register-account-type-detail-dialog"
				>
					{detail ? (
						<>
							<DialogHeader className="shrink-0 space-y-3 border-b px-4 pt-4 pr-12 pb-4 text-left sm:px-5 sm:pt-5">
								<div className="flex items-start gap-3">
									<span className="bg-muted text-foreground dark:bg-white/10 flex size-9 shrink-0 items-center justify-center rounded-md">
										<HugeiconsIcon
											icon={ICONS[detail.id]}
											strokeWidth={2}
											className="size-4.5"
										/>
									</span>
									<div className="min-w-0 flex-1 space-y-1">
										<div className="flex flex-wrap items-center gap-2">
											<DialogTitle className="text-foreground text-base font-semibold tracking-tight">
												{detail.title}
											</DialogTitle>
											{detail.badge ? (
												<span className="bg-primary/10 text-primary dark:bg-primary/20 rounded-md px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
													{detail.badge}
												</span>
											) : null}
										</div>
										<p className="text-muted-foreground text-xs font-medium dark:text-white/70">
											{detail.tagline}
										</p>
									</div>
								</div>
								<div className="space-y-1.5">
									<DialogDescription className="text-muted-foreground text-xs leading-relaxed sm:text-sm dark:text-white/60">
										{detail.summary}
									</DialogDescription>
									<p className="text-foreground/85 text-xs leading-snug font-medium dark:text-white/70">
										Best for: {detail.bestFor}
									</p>
								</div>
							</DialogHeader>

							<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
								<p className="text-muted-foreground mb-3 text-[10px] font-semibold tracking-wide uppercase dark:text-white/45">
									Key Features & Capabilities
								</p>
								<ul className="space-y-2.5">
									{detail.features.map(feature => (
										<li key={feature.label} className="flex gap-2">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												strokeWidth={2}
												className="text-primary mt-0.5 size-3.5 shrink-0"
											/>
											<p className="text-muted-foreground text-xs leading-snug dark:text-white/55">
												<span className="text-foreground/90 font-semibold dark:text-white/80">
													{feature.label}:
												</span>{" "}
												{feature.detail}
											</p>
										</li>
									))}
								</ul>
							</div>

							<div className="bg-muted/40 shrink-0 border-t px-4 py-3 sm:px-5 sm:py-4">
								<Button
									type="button"
									size="lg"
									className="w-full"
									data-testid={`register-account-type-${detail.id}-continue`}
									onClick={() => {
										const selected = detail.id
										setDetailType(null)
										onSelect(selected)
									}}
								>
									{detail.cta} →
								</Button>
							</div>
						</>
					) : null}
				</DialogContent>
			</Dialog>
		</div>
	)
}

interface RegisterAccountTypeBackProps {
	onBack: () => void
	label?: string
}

export function RegisterAccountTypeBack({
	onBack,
	label = "Back to account types",
}: RegisterAccountTypeBackProps) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			className="text-muted-foreground hover:text-foreground -ml-2 h-8 w-fit gap-1 px-2 text-xs"
			onClick={onBack}
			data-testid="register-account-type-back"
		>
			← {label}
		</Button>
	)
}
