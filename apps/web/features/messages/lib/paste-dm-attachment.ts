/** Extensions for the image types a clipboard realistically carries. */
const EXTENSION_BY_MIME: Record<string, string> = {
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/jpg": "jpg",
	"image/gif": "gif",
	"image/webp": "webp",
	"image/bmp": "bmp",
}

function twoDigits(value: number): string {
	return String(value).padStart(2, "0")
}

/** `screenshot-2026-10-14-153012.png` — sortable, and says what it is in a file list. */
export function screenshotFileName(at: Date, mime: string): string {
	const extension = EXTENSION_BY_MIME[mime.toLowerCase()] ?? "png"
	const stamp = [
		at.getFullYear(),
		twoDigits(at.getMonth() + 1),
		twoDigits(at.getDate()),
		`${twoDigits(at.getHours())}${twoDigits(at.getMinutes())}${twoDigits(at.getSeconds())}`,
	].join("-")
	return `screenshot-${stamp}.${extension}`
}

/**
 * The image in a paste, if that is what the paste is.
 *
 * Screenshots arrive on the clipboard as a file called `image.png`, or with no name at all,
 * so they are renamed to something a recipient can recognise in a list of attachments.
 *
 * **A paste carrying text is a text paste.** Copying a spreadsheet range or a rich email
 * puts both an image and its text on the clipboard; taking the picture there would be a
 * surprise, and the person can still use the attach button. Only a paste with an image and
 * nothing to type is treated as an attachment.
 */
export function pastedImageFile(clipboard: DataTransfer | null, at: Date): File | null {
	if (!clipboard) return null
	if (clipboard.getData?.("text/plain")?.trim()) return null

	const image = Array.from(clipboard.files ?? []).find(file =>
		file.type.toLowerCase().startsWith("image/")
	)
	if (!image) return null

	return new File([image], screenshotFileName(at, image.type), {
		type: image.type,
		lastModified: at.getTime(),
	})
}
