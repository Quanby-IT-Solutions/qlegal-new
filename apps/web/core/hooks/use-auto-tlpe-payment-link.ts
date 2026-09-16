"use client"

import * as React from "react"
import type { UseMutationResult } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

interface PaymentStatusLike {
	qrCode?: string | null
	checkoutUrl?: string | null
	selectedPaymentBrand?: string | null
	qrStale?: boolean
	paid?: boolean
}

type TlpePaymentVariables = { paymentOptionCode?: string } | undefined

export type TlpeCreatePaymentMutation = Pick<
	UseMutationResult<unknown, Error, TlpePaymentVariables>,
	"mutateAsync" | "isPending"
>

interface UseAutoTlpePaymentLinkOptions {
	enabled: boolean
	selectedBrandLabel: string
	paymentStatus: PaymentStatusLike | undefined
	createPayment: TlpeCreatePaymentMutation
}

interface UseAutoSinglePaymentLinkOptions<TVariables extends void | TlpePaymentVariables = void> {
	enabled: boolean
	paymentStatus: PaymentStatusLike | undefined
	createPayment: Pick<UseMutationResult<unknown, Error, TVariables>, "mutateAsync" | "isPending">
}

function formatCheckoutError(error: unknown): string {
	const message = getOrpcMutationErrorMessage(error, "Could not start payment.")
	if (message.includes("ER.01.00") || message.includes("500 Internal Server Error")) {
		return "This payment method is temporarily unavailable. Try Maya, Visa, or another option."
	}
	if (message.length > 180) {
		return "Payment checkout failed. Try another payment method."
	}
	return message
}

function readPaymentUrl(paymentStatus: PaymentStatusLike | undefined): string {
	const qrPayload = paymentStatus?.qrCode?.trim() ?? ""
	const checkoutUrl = paymentStatus?.checkoutUrl?.trim() ?? ""
	return qrPayload || checkoutUrl
}

export function useAutoTlpePaymentLink({
	enabled,
	selectedBrandLabel,
	paymentStatus,
	createPayment,
}: UseAutoTlpePaymentLinkOptions) {
	const paymentUrl = readPaymentUrl(paymentStatus)
	const activeBrand = paymentStatus?.selectedPaymentBrand ?? null
	const qrStale = paymentStatus?.qrStale ?? false
	const linkReady = Boolean(paymentUrl) && activeBrand === selectedBrandLabel && !qrStale

	const creatingForBrandRef = React.useRef<string | null>(null)
	const failedBrandRef = React.useRef<string | null>(null)
	const mutateAsyncRef = React.useRef(createPayment.mutateAsync)
	const [checkoutError, setCheckoutError] = React.useState<string | null>(null)
	/** True from create start until linkReady (or failure) — avoids recreate/cancel loops. */
	const [awaitingCheckout, setAwaitingCheckout] = React.useState(false)

	React.useEffect(() => {
		mutateAsyncRef.current = createPayment.mutateAsync
	}, [createPayment.mutateAsync])

	/** Reset failure state when the brand changes; keep an in-flight create for the same brand. */
	React.useEffect(() => {
		failedBrandRef.current = null
		if (creatingForBrandRef.current !== selectedBrandLabel) {
			creatingForBrandRef.current = null
			setAwaitingCheckout(false)
		}
		setCheckoutError(prev => (prev === null ? prev : null))
	}, [selectedBrandLabel])

	React.useEffect(() => {
		if (linkReady || paymentStatus?.paid) {
			creatingForBrandRef.current = null
			setAwaitingCheckout(false)
		}
	}, [linkReady, paymentStatus?.paid])

	React.useEffect(() => {
		if (!enabled || !selectedBrandLabel) return
		if (paymentStatus?.paid) {
			creatingForBrandRef.current = null
			failedBrandRef.current = null
			setAwaitingCheckout(false)
			return
		}
		if (linkReady) {
			creatingForBrandRef.current = null
			failedBrandRef.current = null
			setAwaitingCheckout(false)
			return
		}
		if (failedBrandRef.current === selectedBrandLabel) return
		/** Keep the guard until linkReady so we do not cancel a fresh checkout by recreating. */
		if (creatingForBrandRef.current === selectedBrandLabel) return
		if (createPayment.isPending) return

		creatingForBrandRef.current = selectedBrandLabel
		setAwaitingCheckout(true)
		void mutateAsyncRef
			.current({ paymentOptionCode: selectedBrandLabel })
			.then(() => {
				failedBrandRef.current = null
				setCheckoutError(prev => (prev === null ? prev : null))
			})
			.catch(error => {
				const message = formatCheckoutError(error)
				failedBrandRef.current = selectedBrandLabel
				if (creatingForBrandRef.current === selectedBrandLabel) {
					creatingForBrandRef.current = null
				}
				setAwaitingCheckout(false)
				setCheckoutError(message)
				toast.error(message)
			})
	}, [enabled, selectedBrandLabel, linkReady, createPayment.isPending, paymentStatus?.paid])

	return {
		paymentUrl: linkReady ? paymentUrl : "",
		linkReady,
		preparing:
			Boolean(selectedBrandLabel) &&
			!linkReady &&
			!checkoutError &&
			(createPayment.isPending || awaitingCheckout),
		checkoutError,
	}
}

/** Auto-create checkout when there is no TLPE brand picker. */
export function useAutoSinglePaymentLink<TVariables extends void | TlpePaymentVariables = void>({
	enabled,
	paymentStatus,
	createPayment,
}: UseAutoSinglePaymentLinkOptions<TVariables>) {
	const paymentUrl = readPaymentUrl(paymentStatus)
	const qrStale = paymentStatus?.qrStale ?? false
	const linkReady = Boolean(paymentUrl) && !qrStale

	const attemptRef = React.useRef(false)
	const failedRef = React.useRef(false)
	const mutateAsyncRef = React.useRef(createPayment.mutateAsync)
	const [checkoutError, setCheckoutError] = React.useState<string | null>(null)

	React.useEffect(() => {
		mutateAsyncRef.current = createPayment.mutateAsync
	}, [createPayment.mutateAsync])

	React.useEffect(() => {
		if (!qrStale) return
		failedRef.current = false
		attemptRef.current = false
		setCheckoutError(prev => (prev === null ? prev : null))
	}, [qrStale])

	React.useEffect(() => {
		if (!enabled) return
		if (linkReady) {
			attemptRef.current = false
			failedRef.current = false
			setCheckoutError(prev => (prev === null ? prev : null))
			return
		}
		if (failedRef.current) return
		if (attemptRef.current) return
		if (createPayment.isPending) return

		attemptRef.current = true
		const startCheckout = mutateAsyncRef.current as (
			input?: TlpePaymentVariables
		) => Promise<unknown>
		void startCheckout(undefined)
			.then(() => {
				failedRef.current = false
				setCheckoutError(prev => (prev === null ? prev : null))
			})
			.catch(error => {
				failedRef.current = true
				const message = formatCheckoutError(error)
				setCheckoutError(message)
				toast.error(message)
			})
	}, [enabled, linkReady, createPayment.isPending])

	return {
		paymentUrl: linkReady ? paymentUrl : "",
		linkReady,
		preparing: enabled && !linkReady && !checkoutError && createPayment.isPending,
		checkoutError,
	}
}
