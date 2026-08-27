import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Where the evidence pack is written, one subdirectory per ticket.
///
/// Under `build/` because it is a generated artefact, not source. `mobile-ci.yml` uploads
/// the whole tree with the coverage and SBOM evidence, so every pipeline run carries the
/// AC-A-01 and AC-A-13 screenshots rather than relying on someone remembering to attach
/// them.
const String kEvidenceDir = 'build/evidence';

/// Loads Roboto so captured evidence is legible.
///
/// `flutter test` renders text in a placeholder font whose every glyph is a filled square
/// of the font size. That is fine — better than fine — for the FR-GEN-11 measurement,
/// which becomes conservative: the placeholder is *wider* than any real glyph, so a layout
/// that survives it survives Roboto. It is useless for a screenshot a human is meant to
/// compare against Annex A.
///
/// Roboto ships inside the Flutter SDK that `.flutter-version` pins and that CI clones, so
/// loading it from there is reproducible rather than machine-dependent. If it is missing,
/// capture still runs — the images are simply the placeholder font, and the assertions,
/// which are the actual gate, are unaffected.
Future<bool> loadEvidenceFonts() async {
  final String? root = Platform.environment['FLUTTER_ROOT'] ?? _flutterRoot();
  if (root == null) return false;

  final Map<String, List<String>> families = <String, List<String>>{
    'Roboto': <String>[
      'Roboto-Regular.ttf',
      'Roboto-Medium.ttf',
      'Roboto-Bold.ttf',
    ],
    // Without this the evidence shows every icon as a filled box, which hides exactly
    // the DES-27 pairing (icon + label) a reviewer is checking.
    'MaterialIcons': <String>['MaterialIcons-Regular.otf'],
  };

  bool loadedAny = false;
  for (final MapEntry<String, List<String>> family in families.entries) {
    final FontLoader loader = FontLoader(family.key);
    bool found = false;
    for (final String file in family.value) {
      final File font = File('$root/bin/cache/artifacts/material_fonts/$file');
      if (!font.existsSync()) continue;
      found = true;
      loader.addFont(
        Future<ByteData>.value(ByteData.sublistView(font.readAsBytesSync())),
      );
    }
    if (!found) continue;
    await loader.load();
    loadedAny = true;
  }
  return loadedAny;
}

String? _flutterRoot() {
  // `which flutter` resolves to <root>/bin/flutter; the executable running the test is
  // <root>/bin/cache/dart-sdk/bin/dart, so walk up from there.
  final List<String> parts = Platform.resolvedExecutable.split(
    Platform.pathSeparator,
  );
  final int index = parts.lastIndexOf('bin');
  if (index < 3) return null;
  return parts.sublist(0, index - 2).join(Platform.pathSeparator);
}

/// Writes the widget under [key] to `<kEvidenceDir>/<name>.png`.
///
/// [name] carries its ticket's subdirectory — `fnd-1/buttons@200`, `loc-1/navbar-pseudo@200`.
///
/// PNG encoding is real asynchronous work on the engine's raster thread, and a widget
/// test's fake async never pumps it — awaiting `toByteData` outside `runAsync` hangs the
/// test rather than failing it. Everything that touches the encoder therefore runs inside
/// [WidgetTester.runAsync].
Future<void> captureEvidence(
  WidgetTester tester,
  Key key,
  String name, {
  double pixelRatio = 2.0,
}) async {
  final RenderRepaintBoundary boundary =
      tester.renderObject(find.byKey(key)) as RenderRepaintBoundary;

  final Uint8List? png = await tester.runAsync<Uint8List?>(() async {
    final ui.Image image = await boundary.toImage(pixelRatio: pixelRatio);
    final ByteData? bytes = await image.toByteData(
      format: ui.ImageByteFormat.png,
    );
    image.dispose();
    return bytes?.buffer.asUint8List();
  });
  if (png == null) return;

  final File file = File('$kEvidenceDir/$name.png');
  file.parent.createSync(recursive: true);
  file.writeAsBytesSync(png);
}
