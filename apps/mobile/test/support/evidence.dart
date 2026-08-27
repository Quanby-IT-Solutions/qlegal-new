import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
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
    // The full weight range, not three faces. FND-1's `labelLarge` is w600 and the SDK
    // ships no SemiBold, so with a sparse set the engine had nothing to match and every
    // button label in the evidence pack rendered as filled boxes — the one element a
    // reviewer checks first on an action-led screen.
    'Roboto': <String>[
      'Roboto-Light.ttf',
      'Roboto-Regular.ttf',
      'Roboto-Medium.ttf',
      'Roboto-Bold.ttf',
      'Roboto-Black.ttf',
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
/// Whether [loadEvidenceFonts] has run in this test process.
///
/// Loading is per-process and idempotent; the flag stops every capture re-reading four
/// font files from disk.
bool _fontsLoaded = false;

/// The family the evidence fonts registered under, or `null` if loading failed.
///
/// The harness applies it to the theme. Registering a font is not enough on its own: a
/// `TextStyle` with a null family resolves through the ambient default, which covers most
/// text and **not** the button labels, whose style comes from the button theme. That is
/// why the pack rendered every heading correctly and every call to action as boxes.
String? evidenceFontFamily;

/// Loads the evidence fonts once, then renders a frame so they take effect.
///
/// **This was written and never called.** For eight tickets the pack was captured in the
/// placeholder font — every glyph a filled box — which is fine for the FR-GEN-11
/// measurement, and useless for the Design Conformance side-by-side that ONB-1 and ONB-2
/// name in their Definition of Done. A reviewer cannot compare boxes to Annex A.
///
/// Font loading is real file I/O, so it runs inside [WidgetTester.runAsync] for the same
/// reason the PNG encoder does.
///
/// **Called before the first measurement, not before the first capture.** Loading it
/// lazily meant scale 1.0 was measured in the placeholder font and scale 1.5 in Roboto —
/// different metrics for the same tree, which made the DES-20 growth check compare two
/// incomparable numbers and fail on surfaces that were fine.
Future<String?> ensureEvidenceFonts(WidgetTester tester) async {
  if (_fontsLoaded) return evidenceFontFamily;
  _fontsLoaded = true;
  final bool loaded = await tester.runAsync(loadEvidenceFonts) ?? false;
  evidenceFontFamily = loaded ? 'Roboto' : null;
  return evidenceFontFamily;
}

Future<void> captureEvidence(
  WidgetTester tester,
  Key key,
  String name, {
  double pixelRatio = 2.0,
}) async {
  // Assets resolve through the bundle asynchronously, and a widget test's fake clock
  // never gets there on its own. Without this the brand lockup was simply absent from
  // the welcome screen's evidence — the one element a conformance review looks at first.
  await tester.runAsync(() async {
    for (final Element element in find.byType(Image).evaluate()) {
      final Image image = element.widget as Image;
      await precacheImage(image.image, element);
    }
  });
  // Two bounded pumps, never `pumpAndSettle`: the gallery and the shell both render
  // indefinite progress indicators, and settling on an animation that never ends times
  // the test out rather than failing it.
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 16));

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
