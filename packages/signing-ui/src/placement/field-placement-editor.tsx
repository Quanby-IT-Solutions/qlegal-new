"use client"

import { useEffect, useState } from "react"

import type { SigningUiDataSource, SigningUiField, SigningUiSavedLayout } from "../types.js"
import type { SavedLayout } from "./apply-layout-dialog.js"
import type { DocumentField } from "./field-model.js"
import { FieldPlacementCanvas } from "./field-placement-canvas.js"

type CanvasProps = Parameters<typeof FieldPlacementCanvas>[0]

export type FieldPlacementEditorProps = Omit<CanvasProps, "onSaveFields"> & {
	documentId: string
	/**
	 * The only way a change is stored. The editor does not call a host
	 * callback for field writes, layout saves, or layout deletes.
	 */
	dataSource: SigningUiDataSource
}

function toSigningField(field: DocumentField): SigningUiField {
	return {
		id: field.id,
		type: field.type,
		label: field.label,
		pageNumber: field.position.pageNumber,
		x: field.position.x,
		y: field.position.y,
		width: field.size.width,
		height: field.size.height,
		signed: false,
		rotation: field.rotation,
		recipientId: field.recipientId,
		required: field.required,
		placeholder: field.placeholder,
		options: field.options ?? [],
		purpose: field.purpose ?? null,
	}
}

function toSavedLayout(layout: SigningUiSavedLayout): SavedLayout {
	return {
		id: layout.id,
		name: layout.name,
		layout: layout.layout,
	}
}

/**
 * Host-facing field placement.
 *
 * Add, move, resize, delete and assign go through {@link FieldPlacementCanvas}
 * (the same zoom, gesture and mobile surface Qsign already ships). Every
 * write goes through `dataSource` and nowhere else.
 */
export function FieldPlacementEditor({
	documentId,
	dataSource,
	savedLayouts,
	isLoadingLayouts,
	onSaveLayout: _onSaveLayout,
	onDeleteLayout: _onDeleteLayout,
	recipients,
	...rest
}: FieldPlacementEditorProps) {
	const [layouts, setLayouts] = useState<SavedLayout[] | undefined>(
		savedLayouts?.map(layout => ({ id: layout.id, name: layout.name, layout: layout.layout }))
	)
	const [loadingLayouts, setLoadingLayouts] = useState(Boolean(dataSource.listLayouts))

	async function refreshLayouts() {
		if (!dataSource.listLayouts) return
		setLayouts((await dataSource.listLayouts()).map(toSavedLayout))
	}

	useEffect(() => {
		if (!dataSource.listLayouts) return
		let cancelled = false
		setLoadingLayouts(true)
		void dataSource
			.listLayouts()
			.then(rows => {
				if (!cancelled) setLayouts(rows.map(toSavedLayout))
			})
			.finally(() => {
				if (!cancelled) setLoadingLayouts(false)
			})
		return () => {
			cancelled = true
		}
	}, [dataSource])

	return (
		<FieldPlacementCanvas
			{...rest}
			recipients={recipients}
			savedLayouts={layouts ?? savedLayouts}
			isLoadingLayouts={dataSource.listLayouts ? loadingLayouts : isLoadingLayouts}
			onSaveFields={async fields => {
				if (!dataSource.saveFields) {
					throw new Error("SigningUiDataSource.saveFields is required to place fields")
				}
				await dataSource.saveFields(documentId, fields.map(toSigningField))
			}}
			onSaveLayout={
				dataSource.saveLayout
					? async input => {
							await dataSource.saveLayout?.({ documentId, ...input })
							await refreshLayouts()
						}
					: undefined
			}
			onDeleteLayout={
				dataSource.deleteLayout
					? layoutId => {
							void dataSource.deleteLayout?.(layoutId).then(() => refreshLayouts())
						}
					: undefined
			}
		/>
	)
}
