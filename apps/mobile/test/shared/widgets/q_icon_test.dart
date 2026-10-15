import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The supplied NotarioPH domain icon set.
void main() {
  group('DES11-T01 — every icon in the set is real and bundled', () {
    test('each asset exists and is well-formed SVG', () {
      expect(QIcons.all, isNotEmpty);
      for (final String asset in QIcons.all) {
        final File file = File(asset);
        expect(file.existsSync(), isTrue, reason: '$asset is not on disk');
        final String source = file.readAsStringSync();
        expect(source, contains('<svg'), reason: asset);
        expect(
          source,
          contains('viewBox="0 0 64 64"'),
          reason: '$asset is off the supplied 64px master grid',
        );
      }
    });

    test('the supplied manifest and provenance travel with the masters', () {
      expect(File('assets/icons/notarioph/manifest.json').existsSync(), isTrue);
      expect(File('assets/icons/notarioph/PROVENANCE.md').existsSync(), isTrue);
    });

    test('the folder is declared, or nothing is bundled', () {
      // Flutter asset directories are not recursive and a missing entry fails silently at
      // runtime — the same trap the Qee frames documented (`WN-084`).
      final String pubspec = File('pubspec.yaml').readAsStringSync();
      expect(pubspec, contains('- assets/icons/'));
    });

    test('nothing in the folder is unreferenced', () {
      // An icon nobody uses is one somebody drew and forgot, and it ships anyway.
      final Set<String> onDisk = Directory('assets/icons/notarioph')
          .listSync(recursive: true)
          .whereType<File>()
          .map((File f) => f.path)
          .where((String p) => p.endsWith('.svg'))
          .toSet();
      expect(onDisk, QIcons.all.toSet());
    });

    test('fixed-paint masters have an explicit colour-treatment class', () {
      expect(QIcons.all, hasLength(64));
      expect(QIcons.multicolor, hasLength(13));
      expect(QIcons.multicolor, contains(QIcons.homeFilled));
      expect(QIcons.multicolor, contains(QIcons.error));
      expect(QIcons.multicolor, isNot(contains(QIcons.home)));
      expect(QIcons.multicolor, isNot(contains(QIcons.help)));
    });
  });

  group('DES11-T02 — it behaves like an Icon, because callers treat it as one', () {
    testWidgets('size and colour come from the ambient IconTheme', (
      WidgetTester tester,
    ) async {
      // The property that matters: `QCard`'s hero surface sets an `IconTheme` of white
      // because its gradient is fixed while the scheme is not. An icon that read
      // `colorScheme` instead would repeat WN-135 in a new place.
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          // Centred, so the icon sizes itself. As a bare `home` it is handed tight
          // full-screen constraints and reports those instead.
          home: const Center(
            child: IconTheme(
              data: IconThemeData(color: Color(0xFF00FF00), size: 40),
              child: QIcon(QIcons.notarialSeal),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final SvgPicture svg = tester.widget<SvgPicture>(find.byType(SvgPicture));
      expect(
        svg.colorFilter,
        const ColorFilter.mode(Color(0xFF00FF00), BlendMode.srcIn),
      );
      expect(tester.getSize(find.byType(QIcon)).width, 40);
    });

    testWidgets('an explicit colour wins, for a fixed surface', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          home: const Center(
            child: IconTheme(
              data: IconThemeData(color: Color(0xFF00FF00)),
              child: QIcon(QIcons.notarialSeal, color: QCard.heroForeground),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        tester.widget<SvgPicture>(find.byType(SvgPicture)).colorFilter,
        const ColorFilter.mode(QCard.heroForeground, BlendMode.srcIn),
      );
    });

    testWidgets(
      'intentional multicolor masters are never flattened by tinting',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light(),
            home: const Center(
              child: IconTheme(
                data: IconThemeData(color: Color(0xFF00FF00)),
                child: QIcon(QIcons.homeFilled),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          tester.widget<SvgPicture>(find.byType(SvgPicture)).colorFilter,
          isNull,
        );
      },
    );

    testWidgets('decorative unless given words (DES-11, SF-30)', (
      WidgetTester tester,
    ) async {
      // These sit beside a label that already says what the row is. Announcing both says
      // it twice, which is why the default is silence rather than a guessed name.
      await tester.pumpWidget(
        const MaterialApp(home: Center(child: QIcon(QIcons.signedDocument))),
      );
      await tester.pumpAndSettle();

      expect(
        tester.widget<SvgPicture>(find.byType(SvgPicture)).semanticsLabel,
        isNull,
      );
    });
  });
}
