import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';

/// Client home redesign: the Scan QR screen offers "Upload from gallery" in place of
/// "Type the reference instead", and a photo is read exactly like a camera frame.
void main() {
  const String inviteQr =
      'https://merged-qlegal.quanbyit.com/join/enp/SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V';

  Future<void> pump(
    WidgetTester tester, {
    required GalleryQrDecoder decode,
    List<String>? invites,
    List<String>? decoded,
    GalleryImagePicker? pick,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: ScanDocumentCodeScreen(
            onCode: (_) {},
            onBack: () {},
            onEnpClientInvite: (String token) => invites?.add(token),
            previewBuilder: (_) => const SizedBox.expand(),
            pickGalleryImage: pick ?? () async => '/tmp/qr.png',
            decodeGalleryImage: (String path) {
              decoded?.add(path);
              return decode(path);
            },
          ),
        ),
      ),
    );
    await tester.pump();
  }

  Finder pill() => find.byKey(const Key('scan-upload-from-gallery'));

  testWidgets('the gallery pill replaces typing the reference', (
    WidgetTester tester,
  ) async {
    await pump(tester, decode: (_) async => null);
    expect(pill(), findsOneWidget);
    expect(find.text('Upload from gallery'), findsOneWidget);
    expect(find.byIcon(Icons.image_outlined), findsOneWidget);
    expect(find.text('Type the reference instead'), findsNothing);
  });

  testWidgets('a QR in the photo is handled like a camera scan', (
    WidgetTester tester,
  ) async {
    final List<String> invites = <String>[];
    final List<String> decoded = <String>[];
    await pump(
      tester,
      invites: invites,
      decoded: decoded,
      decode: (_) async => const BarcodeCapture(
        barcodes: <Barcode>[Barcode(rawValue: inviteQr)],
      ),
    );
    await tester.tap(pill());
    await tester.pump();

    expect(decoded, <String>['/tmp/qr.png']);
    expect(invites, <String>['SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V']);
    expect(find.text('No QR code found in this image.'), findsNothing);
  });

  testWidgets('no QR in the photo says so inline', (WidgetTester tester) async {
    final List<String> invites = <String>[];
    await pump(
      tester,
      invites: invites,
      decode: (_) async => const BarcodeCapture(),
    );
    await tester.tap(pill());
    await tester.pump();

    expect(find.text('No QR code found in this image.'), findsOneWidget);
    expect(invites, isEmpty);
  });

  testWidgets('a decoder that fails reads as no QR', (
    WidgetTester tester,
  ) async {
    await pump(tester, decode: (_) async => throw UnsupportedError('sim'));
    await tester.tap(pill());
    await tester.pump();

    expect(find.text('No QR code found in this image.'), findsOneWidget);
  });

  testWidgets('no photo picked: nothing happens', (WidgetTester tester) async {
    final List<String> decoded = <String>[];
    await pump(
      tester,
      decoded: decoded,
      pick: () async => null,
      decode: (_) async => null,
    );
    await tester.tap(pill());
    await tester.pump();

    expect(decoded, isEmpty);
    expect(find.text('No QR code found in this image.'), findsNothing);
  });
}
