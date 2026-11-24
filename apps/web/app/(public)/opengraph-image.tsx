import { brand } from "@/core/brand/brand"
import { SocialCardImage } from "@/core/brand/social-card-image"

export const alt = `${brand.name}: Electronic notarization in the Philippines`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
	return SocialCardImage()
}
