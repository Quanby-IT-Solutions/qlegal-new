"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ShieldUserIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useMutation } from "@tanstack/react-query"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	isValidPhilippinePhoneInput,
	normalizePhilippineMobile,
	sanitizePhoneInput,
} from "@/core/lib/phone-input"
import { orpcClient } from "@/services/orpc/client"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"

export function PhoneRequiredModal() {
	const router = useRouter()
	const signOut = useSignOutMutation()
	const [phone, setPhone] = React.useState("")
	const [touched, setTouched] = React.useState(false)

	const savePhone = useMutation({
		mutationFn: async (phoneE164: string) => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await (orpcClient as any).authProfile.ensureClientProfile()
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await (orpcClient as any).authProfile.update({ phone: phoneE164 })
		},
		onSuccess: () => {
			router.refresh()
		},
	})

	const phoneValid = isValidPhilippinePhoneInput(phone)
	const phoneError =
		touched && !phoneValid
			? "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)"
			: null

	return (
		<Dialog open modal>
			<DialogContent
				showCloseButton={false}
				onEscapeKeyDown={e => e.preventDefault()}
				onPointerDownOutside={e => e.preventDefault()}
				className="w-[min(94vw,28rem)] gap-5 sm:max-w-md"
			>
				<DialogHeader className="gap-3 sm:text-left">
					<div className="flex items-start gap-3">
						<div className="bg-primary/15 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
							<HugeiconsIcon icon={SmartPhone01Icon} className="size-5" strokeWidth={1.75} />
						</div>
						<div className="min-w-0 space-y-1">
							<DialogTitle className="text-lg font-semibold tracking-tight">
								Add your contact number
							</DialogTitle>
							<DialogDescription className="text-sm leading-snug">
								A Philippine mobile number is required to finish setting up your account.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<div className="space-y-2">
					<Label htmlFor="required-phone">Contact number</Label>
					<Input
						id="required-phone"
						type="tel"
						inputMode="tel"
						autoComplete="tel"
						placeholder="09XXXXXXXXX or +639XXXXXXXXX"
						value={phone}
						disabled={savePhone.isPending}
						aria-invalid={phoneError ? true : undefined}
						onBlur={() => setTouched(true)}
						onChange={e => setPhone(sanitizePhoneInput(e.target.value))}
						className="h-10"
					/>
					{phoneError ? (
						<p className="text-destructive text-xs">{phoneError}</p>
					) : (
						<p className="text-muted-foreground text-xs">
							Accepted formats: 09XXXXXXXXX or +639XXXXXXXXX
						</p>
					)}
					{savePhone.isError ? (
						<p className="text-destructive text-xs" role="alert">
							{savePhone.error instanceof Error
								? savePhone.error.message
								: "Could not save contact number. Please try again."}
						</p>
					) : null}
				</div>

				<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
					<Button
						type="button"
						variant="ghost"
						disabled={savePhone.isPending || signOut.isPending}
						onClick={() => signOut.mutate()}
					>
						Sign out
					</Button>
					<Button
						type="button"
						disabled={savePhone.isPending || !phoneValid}
						className="gap-2"
						onClick={() => {
							setTouched(true)
							const normalized = normalizePhilippineMobile(phone)
							if (!normalized) return
							savePhone.mutate(normalized)
						}}
					>
						<HugeiconsIcon icon={ShieldUserIcon} className="size-4" strokeWidth={1.75} />
						{savePhone.isPending ? "Saving…" : "Save and continue"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
