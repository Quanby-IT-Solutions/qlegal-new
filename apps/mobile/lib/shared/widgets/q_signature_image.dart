/// Turning a drawn signature into the thing a server can store (`WN-218`).
///
/// [QSignature] holds strokes as points, which is the right shape for drawing and the
/// wrong shape for filing: `SignMeetingEnbEntryInputSchema` wants
/// `signatureImageData` — a PNG data URL, at least 32 characters, at most 600,000, and
/// rejected outright unless it begins `data:image/`. Nothing in the app produced one, so
/// the notarial book entry could not be signed from a phone at all.
///
/// **Rendered rather than screenshotted.** Capturing the pad's `RepaintBoundary` would
/// also capture its border, its background and whatever the theme made of them. What
/// belongs in a notarial record is the mark the person made, on nothing.
library;

import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_signature_pad.dart';

/// The largest data URL the server will accept, from the contract's own bound.
///
/// Checked here rather than discovered at the point of submission: a signature rejected
/// after the user has acknowledged the entry is a failure at the worst possible moment,
/// and the recovery — re-render smaller — needs the strokes, which by then are gone.
const int kMaxSignatureDataUrlLength = 600000;

/// The shortest string the server treats as an image.
const int kMinSignatureDataUrlLength = 32;

/// Renders [signature] as a transparent PNG data URL.
///
/// [pixelRatio] scales the capture box up so the mark survives being placed on a page at
/// print resolution; the default matches a 3x device. Returns null when there is nothing
/// to render — an empty pad, or one whose capture size was never established — because
/// "no signature" is a state the caller must handle rather than an error to throw at it.
///
/// **Falls back to a smaller render rather than failing.** If the encoded result exceeds
/// [kMaxSignatureDataUrlLength] it is re-rendered at 1x. A signature dense enough to
/// overflow at 1x does not exist at this stroke width, but the guard costs nothing and
/// the alternative is a server-side rejection the user cannot act on.
Future<String?> encodeSignatureAsPngDataUrl(
  QSignature signature, {
  double pixelRatio = 3,
}) async {
  if (signature.isEmpty) return null;
  final Size size = signature.size;
  if (size.width <= 0 || size.height <= 0) return null;

  final String? encoded = await _render(signature, pixelRatio);
  if (encoded == null) return null;
  if (encoded.length <= kMaxSignatureDataUrlLength) return encoded;

  final String? smaller = await _render(signature, 1);
  if (smaller == null || smaller.length > kMaxSignatureDataUrlLength) {
    return null;
  }
  return smaller;
}

Future<String?> _render(QSignature signature, double pixelRatio) async {
  final Size size = signature.size;
  final ui.PictureRecorder recorder = ui.PictureRecorder();
  final Canvas canvas = Canvas(recorder);
  canvas.scale(pixelRatio);

  // The same geometry the pad drew with, so the filed mark is the one the user watched
  // themselves make. Only the colour differs, and [AppSemanticColors.signatureInk]
  // explains why it has to.
  final Paint paint = Paint()
    ..color = AppSemanticColors.signatureInk
    ..strokeWidth = AppSizing.signatureStrokeWidth
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round
    ..style = PaintingStyle.stroke;

  for (final List<Offset> stroke in signature.strokes) {
    if (stroke.length < 2) continue;
    final Path path = Path()..moveTo(stroke.first.dx, stroke.first.dy);
    for (final Offset point in stroke.skip(1)) {
      path.lineTo(point.dx, point.dy);
    }
    canvas.drawPath(path, paint);
  }

  final ui.Picture picture = recorder.endRecording();
  try {
    final ui.Image image = await picture.toImage(
      (size.width * pixelRatio).ceil(),
      (size.height * pixelRatio).ceil(),
    );
    try {
      final ByteData? bytes = await image.toByteData(
        format: ui.ImageByteFormat.png,
      );
      if (bytes == null) return null;
      final String base64Png = base64Encode(
        bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
      );
      final String dataUrl = 'data:image/png;base64,$base64Png';
      // A data URL too short to be an image is not one. The server enforces the same
      // floor; failing here keeps the reason in the app, where it can be shown.
      return dataUrl.length < kMinSignatureDataUrlLength ? null : dataUrl;
    } finally {
      // Released explicitly: a `ui.Image` holds native memory that the Dart collector
      // does not account for, and this runs inside a live video session.
      image.dispose();
    }
  } finally {
    picture.dispose();
  }
}
