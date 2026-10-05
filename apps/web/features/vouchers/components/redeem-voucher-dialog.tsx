"use client"

import * as React from "react"
import { REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/core/components/ui/input-otp"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useRedeemQreditVoucherMutation } from "@/features/vouchers/api/vouchers.hooks"

const CODE_LENGTH = 6

function normalizeVoucherCode(value: string): string {
	return value
		.replace(/[^a-zA-Z0-9]/g, "")
		.toUpperCase()
		.slice(0, CODE_LENGTH)
}

interface RedeemVoucherDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function RedeemVoucherDialog({ open, onOpenChange }: RedeemVoucherDialogProps) {
	const [code, setCode] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const redeem = useRedeemQreditVoucherMutation()

	const handleOpenChange = (next: boolean) => {
		if (!next) {
			setCode("")
			setError(null)
			redeem.reset()
		}
		onOpenChange(next)
	}

	const submit = (event?: React.FormEvent) => {
		event?.preventDefault()
		if (code.length !== CODE_LENGTH || redeem.isPending) return
		setError(null)
		redeem.mutate(code, {
			onSuccess: result => {
				toast.success(`Voucher redeemed: +${result.qredits} Qredits`, {
					description:
						result.debtRepaid > 0
							? `${result.debtRepaid} Qredits went to outstanding charges. Personal balance: ${result.availableTokens}.`
							: `Personal balance: ${result.availableTokens} Qredits.`,
				})
				handleOpenChange(false)
			},
			onError: e =>
				setError(getOrpcMutationErrorMessage(e, "Could not redeem this voucher. Try again.")),
		})
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent>
				<form onSubmit={submit} className="flex flex-col gap-4">
					<DialogHeader>
						<DialogTitle>Redeem voucher</DialogTitle>
						<DialogDescription>
							Enter your 6-character voucher code. The Qredits go to your personal wallet.
						</DialogDescription>
					</DialogHeader>

					<div className="flex flex-col items-center gap-2 py-2">
						<InputOTP
							maxLength={CODE_LENGTH}
							value={code}
							onChange={(value: string) => {
								setCode(normalizeVoucherCode(value))
								if (error) setError(null)
							}}
							pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
							pasteTransformer={normalizeVoucherCode}
							inputMode="text"
							autoComplete="off"
							autoCapitalize="characters"
							disabled={redeem.isPending}
							aria-label="Voucher code"
							aria-invalid={error ? true : undefined}
							autoFocus
						>
							<InputOTPGroup className="gap-1.5">
								{Array.from({ length: CODE_LENGTH }).map((_, i) => (
									<InputOTPSlot
										key={i}
										index={i}
										aria-invalid={error ? true : undefined}
										className="size-10 rounded-md border-l font-mono text-base font-semibold uppercase"
									/>
								))}
							</InputOTPGroup>
						</InputOTP>
						<p
							role="alert"
							aria-live="polite"
							className="text-destructive min-h-5 text-center text-xs"
						>
							{error}
						</p>
					</div>

					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={code.length !== CODE_LENGTH || redeem.isPending}>
							{redeem.isPending ? "Redeeming…" : "Redeem"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
