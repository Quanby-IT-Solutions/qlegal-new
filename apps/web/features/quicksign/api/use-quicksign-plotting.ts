"use client"

import * as React from "react"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"

import {
	useCompleteQuicksignPlottingMutation,
	useQuicksignPlotLinkMutation,
} from "./quicksign.hooks"

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500

export function useQuicksignPlotting(args: {
	projectId: string | null
	documentName: string | null
	onPlotterOpened?: () => void
	onPlottingComplete: () => void
}) {
	const plotLinkMutation = useQuicksignPlotLinkMutation()
	const completePlotting = useCompleteQuicksignPlottingMutation()

	const [plotConfirmOpen, setPlotConfirmOpen] = React.useState(false)
	const [isOpeningPlotter, setIsOpeningPlotter] = React.useState(false)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [plotterOpened, setPlotterOpened] = React.useState(false)

	const cachedPlotLinkRef = React.useRef<string | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const plotOpenedAtRef = React.useRef(0)
	const plotConfirmTriggeredRef = React.useRef(false)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)

	const clearPlotWatchers = React.useCallback(() => {
		if (plotPollIntervalRef.current) {
			clearInterval(plotPollIntervalRef.current)
			plotPollIntervalRef.current = null
		}
		plotListenersCleanupRef.current?.()
		plotListenersCleanupRef.current = null
		plotPopupWindowRef.current = null
	}, [])

	React.useEffect(() => {
		return () => clearPlotWatchers()
	}, [clearPlotWatchers])

	React.useEffect(() => {
		cachedPlotLinkRef.current = null
		setPlotterOpened(false)
		setPlotConfirmOpen(false)
		plotConfirmTriggeredRef.current = false
		clearPlotWatchers()
	}, [args.projectId, clearPlotWatchers])

	const tryOpenPlotConfirmDialog = React.useCallback(() => {
		if (plotConfirmTriggeredRef.current) return
		if (Date.now() - plotOpenedAtRef.current < POPUP_MIN_OPEN_MS) return

		const win = plotPopupWindowRef.current
		if (win && !win.closed) return

		plotConfirmTriggeredRef.current = true
		clearPlotWatchers()
		setPlotConfirmOpen(true)
	}, [clearPlotWatchers])

	const openPlotter = React.useCallback(async () => {
		const projectId = args.projectId
		if (!projectId) return

		clearPlotWatchers()
		plotConfirmTriggeredRef.current = false
		setIsOpeningPlotter(true)

		try {
			let link = cachedPlotLinkRef.current
			if (!link) {
				const result = await plotLinkMutation.mutateAsync(projectId)
				link = result.plotLink
				cachedPlotLinkRef.current = link
			}

			if (!link) {
				toast.error("Could not load the DocOnChain plotter link.")
				return
			}

			const plotTab = openDoconchainTab(link)
			if (!plotTab) {
				toast.error(
					"Could not open the plotter. Allow pop-ups for this site, then try again."
				)
				return
			}

			plotPopupWindowRef.current = plotTab
			plotOpenedAtRef.current = Date.now()
			setPlotterOpened(true)
			args.onPlotterOpened?.()

			const onPlotTabMaybeClosed = () => tryOpenPlotConfirmDialog()

			plotPollIntervalRef.current = setInterval(onPlotTabMaybeClosed, POLL_MS)

			const onFocus = () => onPlotTabMaybeClosed()
			const onVisibility = () => {
				if (document.visibilityState === "visible") onPlotTabMaybeClosed()
			}
			window.addEventListener("focus", onFocus)
			document.addEventListener("visibilitychange", onVisibility)
			plotListenersCleanupRef.current = () => {
				window.removeEventListener("focus", onFocus)
				document.removeEventListener("visibilitychange", onVisibility)
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not open the plotter."))
		} finally {
			setIsOpeningPlotter(false)
		}
	}, [args, clearPlotWatchers, plotLinkMutation, tryOpenPlotConfirmDialog])

	const confirmPlotDone = React.useCallback(async () => {
		const projectId = args.projectId
		if (!projectId) {
			setPlotConfirmOpen(false)
			return
		}

		setIsConfirmingPlot(true)
		try {
			await completePlotting.mutateAsync(projectId)
			setPlotConfirmOpen(false)
			toast.success("Document marked as plotted. Continue to schedule your QuickSign session.")
			args.onPlottingComplete()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
		} finally {
			setIsConfirmingPlot(false)
		}
	}, [args, completePlotting])

	return {
		openPlotter,
		isOpeningPlotter,
		plotterOpened,
		plotConfirmOpen,
		setPlotConfirmOpen,
		isConfirmingPlot,
		confirmPlotDone,
		plotConfirmDocumentName: args.documentName,
	}
}
