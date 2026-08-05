using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

class Program {
	static bool IsBg(byte r, byte g, byte b) {
		int max = Math.Max(r, Math.Max(g, b));
		int min = Math.Min(r, Math.Min(g, b));
		if (max - min > 12) return false;
		int avg = (r + g + b) / 3;
		return avg >= 40 && avg <= 120;
	}

	static void Main(string[] args) {
		string src = args[0];
		using (var img = new Bitmap(src)) {
			int w = img.Width, h = img.Height;
			var srcData = img.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
			int srcStride = srcData.Stride;
			byte[] srcBytes = new byte[srcStride * h];
			Marshal.Copy(srcData.Scan0, srcBytes, 0, srcBytes.Length);
			img.UnlockBits(srcData);

			using (var outBmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
				var outData = outBmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
				int outStride = outData.Stride;
				byte[] outBytes = new byte[outStride * h];
				int minX = w, minY = h, maxX = 0, maxY = 0;
				for (int y = 0; y < h; y++) {
					for (int x = 0; x < w; x++) {
						int si = y * srcStride + x * 3;
						int oi = y * outStride + x * 4;
						byte b = srcBytes[si], g = srcBytes[si + 1], r = srcBytes[si + 2];
						if (IsBg(r, g, b)) {
							outBytes[oi] = 0; outBytes[oi + 1] = 0; outBytes[oi + 2] = 0; outBytes[oi + 3] = 0;
						} else {
							outBytes[oi] = b; outBytes[oi + 1] = g; outBytes[oi + 2] = r; outBytes[oi + 3] = 255;
							if (x < minX) minX = x; if (y < minY) minY = y;
							if (x > maxX) maxX = x; if (y > maxY) maxY = y;
						}
					}
				}
				Marshal.Copy(outBytes, 0, outData.Scan0, outBytes.Length);
				outBmp.UnlockBits(outData);

				int pad = 8;
				minX = Math.Max(0, minX - pad); minY = Math.Max(0, minY - pad);
				maxX = Math.Min(w - 1, maxX + pad); maxY = Math.Min(h - 1, maxY + pad);
				int cw = maxX - minX + 1, ch = maxY - minY + 1;
				using (var crop = new Bitmap(cw, ch, PixelFormat.Format32bppArgb))
				using (var gfx = Graphics.FromImage(crop)) {
					gfx.CompositingMode = System.Drawing.Drawing2D.CompositingMode.SourceCopy;
					gfx.DrawImage(outBmp, new Rectangle(0, 0, cw, ch), new Rectangle(minX, minY, cw, ch), GraphicsUnit.Pixel);
					for (int i = 1; i < args.Length; i++) {
						crop.Save(args[i], ImageFormat.Png);
						Console.WriteLine("Wrote " + args[i] + " (" + cw + "x" + ch + ")");
					}
					Console.WriteLine("cornerA=" + crop.GetPixel(0, 0).A);
				}
			}
		}
	}
}
