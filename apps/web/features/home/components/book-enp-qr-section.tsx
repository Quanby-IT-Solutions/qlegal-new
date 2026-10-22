import { BookEnpQr } from "@/features/home/components/book-enp-qr"

export function BookEnpQrSection() {
	return (
		<section
			id="enp-booking-qr"
			className="relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-label="Schedule with an ENP"
		>
			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<BookEnpQr />
			</div>
		</section>
	)
}
