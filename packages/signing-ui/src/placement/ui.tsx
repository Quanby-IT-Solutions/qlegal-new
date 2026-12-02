"use client"

import { createContext, useContext, type ComponentProps, type ReactNode } from "react"

import {
	Alert as DefaultAlert,
	AlertDescription as DefaultAlertDescription,
	AlertDialog as DefaultAlertDialog,
	AlertDialogAction as DefaultAlertDialogAction,
	AlertDialogCancel as DefaultAlertDialogCancel,
	AlertDialogContent as DefaultAlertDialogContent,
	AlertDialogDescription as DefaultAlertDialogDescription,
	AlertDialogFooter as DefaultAlertDialogFooter,
	AlertDialogHeader as DefaultAlertDialogHeader,
	AlertDialogTitle as DefaultAlertDialogTitle,
	Button as DefaultButton,
	Dialog as DefaultDialog,
	DialogContent as DefaultDialogContent,
	DialogDescription as DefaultDialogDescription,
	DialogFooter as DefaultDialogFooter,
	DialogHeader as DefaultDialogHeader,
	DialogTitle as DefaultDialogTitle,
	Input as DefaultInput,
	Label as DefaultLabel,
} from "./host-ui.js"

export type PlacementUi = {
	Button: typeof DefaultButton
	Label: typeof DefaultLabel
	Input: typeof DefaultInput
	Alert: typeof DefaultAlert
	AlertDescription: typeof DefaultAlertDescription
	Dialog: typeof DefaultDialog
	DialogContent: typeof DefaultDialogContent
	DialogHeader: typeof DefaultDialogHeader
	DialogTitle: typeof DefaultDialogTitle
	DialogDescription: typeof DefaultDialogDescription
	DialogFooter: typeof DefaultDialogFooter
	AlertDialog: typeof DefaultAlertDialog
	AlertDialogContent: typeof DefaultAlertDialogContent
	AlertDialogHeader: typeof DefaultAlertDialogHeader
	AlertDialogTitle: typeof DefaultAlertDialogTitle
	AlertDialogDescription: typeof DefaultAlertDialogDescription
	AlertDialogFooter: typeof DefaultAlertDialogFooter
	AlertDialogCancel: typeof DefaultAlertDialogCancel
	AlertDialogAction: typeof DefaultAlertDialogAction
}

const defaultPlacementUi: PlacementUi = {
	Button: DefaultButton,
	Label: DefaultLabel,
	Input: DefaultInput,
	Alert: DefaultAlert,
	AlertDescription: DefaultAlertDescription,
	Dialog: DefaultDialog,
	DialogContent: DefaultDialogContent,
	DialogHeader: DefaultDialogHeader,
	DialogTitle: DefaultDialogTitle,
	DialogDescription: DefaultDialogDescription,
	DialogFooter: DefaultDialogFooter,
	AlertDialog: DefaultAlertDialog,
	AlertDialogContent: DefaultAlertDialogContent,
	AlertDialogHeader: DefaultAlertDialogHeader,
	AlertDialogTitle: DefaultAlertDialogTitle,
	AlertDialogDescription: DefaultAlertDialogDescription,
	AlertDialogFooter: DefaultAlertDialogFooter,
	AlertDialogCancel: DefaultAlertDialogCancel,
	AlertDialogAction: DefaultAlertDialogAction,
}

const placementUiContext = createContext<PlacementUi>(defaultPlacementUi)

/** Hosts pass their own dialog and button primitives. The default is the package set. */
export function PlacementUiProvider({ ui, children }: { ui: PlacementUi; children: ReactNode }) {
	return <placementUiContext.Provider value={ui}>{children}</placementUiContext.Provider>
}

export function usePlacementUi(): PlacementUi {
	return useContext(placementUiContext)
}

export function Button(props: ComponentProps<PlacementUi["Button"]>) {
	const Impl = usePlacementUi().Button
	return <Impl {...props} />
}
export function Label(props: ComponentProps<PlacementUi["Label"]>) {
	const Impl = usePlacementUi().Label
	return <Impl {...props} />
}
export function Input(props: ComponentProps<PlacementUi["Input"]>) {
	const Impl = usePlacementUi().Input
	return <Impl {...props} />
}
export function Alert(props: ComponentProps<PlacementUi["Alert"]>) {
	const Impl = usePlacementUi().Alert
	return <Impl {...props} />
}
export function AlertDescription(props: ComponentProps<PlacementUi["AlertDescription"]>) {
	const Impl = usePlacementUi().AlertDescription
	return <Impl {...props} />
}
export function Dialog(props: ComponentProps<PlacementUi["Dialog"]>) {
	const Impl = usePlacementUi().Dialog
	return <Impl {...props} />
}
export function DialogContent(props: ComponentProps<PlacementUi["DialogContent"]>) {
	const Impl = usePlacementUi().DialogContent
	return <Impl {...props} />
}
export function DialogHeader(props: ComponentProps<PlacementUi["DialogHeader"]>) {
	const Impl = usePlacementUi().DialogHeader
	return <Impl {...props} />
}
export function DialogTitle(props: ComponentProps<PlacementUi["DialogTitle"]>) {
	const Impl = usePlacementUi().DialogTitle
	return <Impl {...props} />
}
export function DialogDescription(props: ComponentProps<PlacementUi["DialogDescription"]>) {
	const Impl = usePlacementUi().DialogDescription
	return <Impl {...props} />
}
export function DialogFooter(props: ComponentProps<PlacementUi["DialogFooter"]>) {
	const Impl = usePlacementUi().DialogFooter
	return <Impl {...props} />
}
export function AlertDialog(props: ComponentProps<PlacementUi["AlertDialog"]>) {
	const Impl = usePlacementUi().AlertDialog
	return <Impl {...props} />
}
export function AlertDialogContent(props: ComponentProps<PlacementUi["AlertDialogContent"]>) {
	const Impl = usePlacementUi().AlertDialogContent
	return <Impl {...props} />
}
export function AlertDialogHeader(props: ComponentProps<PlacementUi["AlertDialogHeader"]>) {
	const Impl = usePlacementUi().AlertDialogHeader
	return <Impl {...props} />
}
export function AlertDialogTitle(props: ComponentProps<PlacementUi["AlertDialogTitle"]>) {
	const Impl = usePlacementUi().AlertDialogTitle
	return <Impl {...props} />
}
export function AlertDialogDescription(
	props: ComponentProps<PlacementUi["AlertDialogDescription"]>
) {
	const Impl = usePlacementUi().AlertDialogDescription
	return <Impl {...props} />
}
export function AlertDialogFooter(props: ComponentProps<PlacementUi["AlertDialogFooter"]>) {
	const Impl = usePlacementUi().AlertDialogFooter
	return <Impl {...props} />
}
export function AlertDialogCancel(props: ComponentProps<PlacementUi["AlertDialogCancel"]>) {
	const Impl = usePlacementUi().AlertDialogCancel
	return <Impl {...props} />
}
export function AlertDialogAction(props: ComponentProps<PlacementUi["AlertDialogAction"]>) {
	const Impl = usePlacementUi().AlertDialogAction
	return <Impl {...props} />
}
