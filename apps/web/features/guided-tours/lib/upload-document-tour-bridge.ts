type UploadDocumentTourHandlers = {
	open: () => void
	close: () => void
}

let handlers: UploadDocumentTourHandlers | null = null

export function registerUploadDocumentTourHandlers(next: UploadDocumentTourHandlers) {
	handlers = next
	return () => {
		if (handlers === next) handlers = null
	}
}

export function openUploadDocumentForTour() {
	handlers?.open()
}

export function closeUploadDocumentForTour() {
	handlers?.close()
}
