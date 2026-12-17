import 'package:flutter/rendering.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';

/// Option A5 — the greeting card under the top bar, and Recent transactions as one
/// grouped card of single-line rows.
void main() {
  const List<HomeDocument> docs = <HomeDocument>[
    HomeDocument(
      id: '1',
      title: 'Authorization Letter',
      status: HomeDocumentStatus.inProgress,
    ),
    HomeDocument(
      id: '2',
      title: 'Affidavit of Loss with a very long file name that runs on',
      status: HomeDocumentStatus.completed,
    ),
    HomeDocument(
      id: '3',
      title: 'Deed of Sale',
      status: HomeDocumentStatus.inProgress,
    ),
  ];

  Future<void> pump(
    WidgetTester tester, {
    String? firstName = 'Maria',
    DateTime? at,
    List<HomeDocument> documents = docs,
    ValueChanged<HomeDocument>? onOpen,
    double? width,
  }) async {
    await tester.binding.setSurfaceSize(const Size(390, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: SizedBox(
              width: width,
              child: HomeDashboard(
                summary: HomeSummary(
                  firstName: firstName,
                  isVerified: true,
                  documents: documents,
                ),
                now: at ?? DateTime(2026, 12, 16, 9),
                enps: const AsyncValue<List<NotaryOption>>.data(
                  <NotaryOption>[],
                ),
                onSeeAllDocuments: () {},
                onOpenDocument: onOpen ?? (HomeDocument _) {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  AppL10n l10nOf(WidgetTester tester) =>
      AppL10n.of(tester.element(find.byType(HomeDashboard)));

  group('A5 — greeting card', () {
    testWidgets('sits under the top bar and above Our ENPs', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final Rect bar = tester.getRect(find.byKey(const Key('home-logo')));
      final Rect card = tester.getRect(find.byKey(const Key('home-greeting')));
      final double enps = tester
          .getTopLeft(find.byKey(const Key('home-enps-header')))
          .dy;
      expect(card.top, greaterThan(bar.bottom));
      expect(card.bottom, lessThan(enps));
      expect(card.height, greaterThanOrEqualTo(96));
      // 5px side margins (Vencent, 2026-12-16).
      expect(card.width, closeTo(390 - 10, 1));
      expect(find.byKey(const Key('home-greeting-icon')), findsOneWidget);
    });

    testWidgets(
      'restyle: waving hand above the greeting, radius 28, blue glow',
      (WidgetTester tester) async {
        await pump(tester);
        final Finder wave = find.byKey(const Key('home-greeting-wave'));
        expect(wave, findsOneWidget);
        expect(tester.widget<Text>(wave).data, '👋');
        expect(
          tester.getBottomLeft(wave).dy,
          lessThanOrEqualTo(
            tester.getTopLeft(find.byKey(const Key('home-greeting-line'))).dy,
          ),
        );
        final DecoratedBox card = tester.widget<DecoratedBox>(
          find.byKey(const Key('home-greeting')),
        );
        final BoxDecoration deco = card.decoration as BoxDecoration;
        expect(deco.borderRadius, BorderRadius.circular(28));
        final BoxShadow glow = deco.boxShadow!.single;
        expect(glow.color.b, greaterThan(glow.color.r));
        expect(glow.color.a, lessThan(0.5));
        expect(glow.blurRadius, greaterThanOrEqualTo(20));
        expect(glow.offset.dy, greaterThan(0));
        final Text line = tester.widget<Text>(
          find.descendant(
            of: find.byKey(const Key('home-greeting-line')),
            matching: find.byType(Text),
          ),
        );
        expect(line.style!.fontWeight, FontWeight.w400);
      },
    );

    testWidgets('restyle: illustration and blobs are decorative only, and the '
        'text stays clear of the illustration', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pump(tester);
      final Finder art = find.byKey(const Key('home-greeting-icon'));
      expect(art, findsOneWidget);
      expect(find.byKey(const Key('home-greeting-blobs')), findsOneWidget);
      for (final String key in <String>[
        'home-greeting-icon',
        'home-greeting-blobs',
        'home-greeting-wave',
      ]) {
        expect(
          find.ancestor(
            of: find.byKey(Key(key)),
            matching: find.byType(ExcludeSemantics),
          ),
          findsWidgets,
          reason: key,
        );
      }
      final Rect artRect = tester.getRect(art);
      for (final String key in <String>[
        'home-greeting-line',
        'home-greeting-name',
      ]) {
        expect(
          tester.getRect(find.byKey(Key(key))).right,
          lessThanOrEqualTo(artRect.left),
          reason: key,
        );
      }
      semantics.dispose();
    });

    testWidgets(
      'restyle: large text scales down without overflow or ellipsis',
      (WidgetTester tester) async {
        tester.platformDispatcher.textScaleFactorTestValue = 2.0;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await pump(tester, firstName: 'Maria');
        expect(tester.takeException(), isNull);
        for (final String key in <String>[
          'home-greeting-line',
          'home-greeting-name',
        ]) {
          final RenderParagraph p = tester.renderObject<RenderParagraph>(
            find.descendant(
              of: find.byKey(Key(key)),
              matching: find.byType(Text),
            ),
          );
          expect(p.didExceedMaxLines, isFalse, reason: key);
        }
      },
    );

    testWidgets('morning, afternoon and evening follow the local time', (
      WidgetTester tester,
    ) async {
      await pump(tester, at: DateTime(2026, 12, 16, 8));
      final AppL10n l10n = l10nOf(tester);
      expect(find.text(l10n.clientHomeGreetingMorning), findsOneWidget);

      await pump(tester, at: DateTime(2026, 12, 16, 11, 59));
      expect(find.text(l10n.clientHomeGreetingMorning), findsOneWidget);

      await pump(tester, at: DateTime(2026, 12, 16, 12));
      expect(find.text(l10n.clientHomeGreetingAfternoon), findsOneWidget);

      await pump(tester, at: DateTime(2026, 12, 16, 17, 59));
      expect(find.text(l10n.clientHomeGreetingAfternoon), findsOneWidget);

      await pump(tester, at: DateTime(2026, 12, 16, 18));
      expect(find.text(l10n.clientHomeGreetingEvening), findsOneWidget);

      await pump(tester, at: DateTime(2026, 12, 16, 23));
      expect(find.text(l10n.clientHomeGreetingEvening), findsOneWidget);
    });

    testWidgets('shows the first name, large and bold, under the greeting', (
      WidgetTester tester,
    ) async {
      await pump(tester, firstName: 'Maria');
      final Finder name = find.byKey(const Key('home-greeting-name'));
      expect(name, findsOneWidget);
      Text textOf(Finder keyed) => tester.widget<Text>(
        find.descendant(of: keyed, matching: find.byType(Text)),
      );
      expect(textOf(name).data, 'Maria');
      expect(
        tester.getTopLeft(name).dy,
        greaterThan(
          tester.getTopLeft(find.byKey(const Key('home-greeting-line'))).dy,
        ),
      );
      final TextStyle style = textOf(name).style!;
      final TextStyle line = textOf(
        find.byKey(const Key('home-greeting-line')),
      ).style!;
      expect(style.fontWeight!.value, greaterThan(line.fontWeight!.value));
      expect(style.fontSize!, greaterThan(line.fontSize!));
    });

    testWidgets('with no name, only the greeting line', (
      WidgetTester tester,
    ) async {
      for (final String? none in <String?>[null, '', '   ']) {
        await pump(tester, firstName: none);
        expect(find.byKey(const Key('home-greeting')), findsOneWidget);
        expect(find.byKey(const Key('home-greeting-line')), findsOneWidget);
        expect(find.byKey(const Key('home-greeting-name')), findsNothing);
      }
    });
  });

  group('A5 — Recent transactions as one grouped card', () {
    testWidgets('one card holds the header and every row', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final Finder card = find.byKey(const Key('home-recent-card'));
      expect(card, findsOneWidget);
      expect(find.text('Recent transactions'), findsOneWidget);
      for (final String key in <String>[
        'home-transactions-header',
        'home-transactions-view-all',
        'home-recent-1',
        'home-recent-2',
        'home-recent-3',
      ]) {
        expect(
          find.descendant(of: card, matching: find.byKey(Key(key))),
          findsOneWidget,
          reason: key,
        );
      }
      final Container box = tester.widget<Container>(card);
      final BoxDecoration deco = box.decoration! as BoxDecoration;
      expect(deco.borderRadius, BorderRadius.circular(18));
      expect(deco.border, isNotNull);
    });

    testWidgets('a full-width divider under the header, inset ones between rows', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final Rect card = tester.getRect(
        find.byKey(const Key('home-recent-card')),
      );
      for (final String id in <String>['1', '2', '3']) {
        final Finder d = find.byKey(Key('home-recent-divider-$id'));
        expect(d, findsOneWidget);
        final Divider divider = tester.widget<Divider>(d);
        // Vencent: the divider under the header spans the card; those between rows
        // are inset to where the row text starts.
        expect(divider.indent, id == '1' ? 0 : 58);
        expect(divider.color!.a, closeTo(0.4, 0.01));
        // The Divider box spans the card; its indent starts the line after the icon.
        final Rect r = tester.getRect(d);
        if (id == '1') {
          expect(r.left + divider.indent!, closeTo(card.left, 1.5));
        } else {
          expect(
            r.left + divider.indent!,
            greaterThanOrEqualTo(card.left + 14 + 34),
          );
        }
        expect(r.right, lessThanOrEqualTo(card.right));
      }
      // Each divider sits above its row.
      expect(
        tester.getTopLeft(find.byKey(const Key('home-recent-divider-2'))).dy,
        greaterThanOrEqualTo(
          tester.getBottomLeft(find.byKey(const Key('home-recent-1'))).dy - 1,
        ),
      );
    });

    testWidgets('rows are single line, about 56px, with no subtitle', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      for (final String id in <String>['1', '2', '3']) {
        final Finder row = find.byKey(Key('home-recent-$id'));
        expect(tester.getSize(row).height, 56);
        final List<Text> texts = tester
            .widgetList<Text>(
              find.descendant(of: row, matching: find.byType(Text)),
            )
            .toList();
        expect(texts, hasLength(2), reason: 'file name and status pill only');
        expect(texts.first.maxLines, 1);
      }
      final Text long = tester.widget<Text>(
        find.text('Affidavit of Loss with a very long file name that runs on'),
      );
      expect(long.maxLines, 1);
      expect(
        find.descendant(
          of: find.byKey(const Key('home-recent-2')),
          matching: find.byIcon(Icons.chevron_right),
        ),
        findsOneWidget,
      );
    });

    testWidgets('a row still opens its own document', (
      WidgetTester tester,
    ) async {
      final List<String> opened = <String>[];
      await pump(tester, onOpen: (HomeDocument d) => opened.add(d.id));
      await tester.tap(find.byKey(const Key('home-recent-2')));
      await tester.pumpAndSettle();
      expect(opened, <String>['2']);
    });
  });

  group('Vencent follow-ups 2026-12-16', () {
    testWidgets('the greeting shows the full name it is given, bold', (
      WidgetTester tester,
    ) async {
      await pump(tester, firstName: 'Maria Clara Santos');
      final Finder name = find.byKey(const Key('home-greeting-name'));
      expect(
        find.descendant(of: name, matching: find.text('Maria Clara Santos')),
        findsOneWidget,
      );
      final Text text = tester.widget<Text>(
        find.descendant(of: name, matching: find.byType(Text)),
      );
      expect(text.style?.fontWeight, FontWeight.w800);
    });

    testWidgets('a long full name scales down on one line, no overflow', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        firstName: 'Maria Christina Santos Dela Cruz Villanueva',
      );
      expect(tester.takeException(), isNull);
      final Finder name = find.byKey(const Key('home-greeting-name'));
      expect(
        find.descendant(of: name, matching: find.byType(FittedBox)),
        findsOneWidget,
      );
      final Rect card = tester.getRect(find.byKey(const Key('home-greeting')));
      final Rect n = tester.getRect(name);
      expect(n.right, lessThanOrEqualTo(card.right));
    });

    testWidgets(
      'the greeting card has 5px side margins at 390; others keep 20',
      (WidgetTester tester) async {
        await pump(tester);
        final Rect card = tester.getRect(
          find.byKey(const Key('home-greeting')),
        );
        expect(card.left, 5);
        expect(390 - card.right, 5);
        expect(card.width, 380);
        final Rect header = tester.getRect(
          find.byKey(const Key('home-enps-header')),
        );
        expect(header.left, 20);
      },
    );
  });

  testWidgets(
    'the greeting card has 5px side margins, wider than the sections',
    (WidgetTester tester) async {
      await pump(tester);
      final Rect greeting = tester.getRect(
        find.byKey(const Key('home-greeting')),
      );
      final Rect card = tester.getRect(
        find.byKey(const Key('home-recent-card')),
      );
      expect(greeting.left, closeTo(5, 0.5));
      expect(390 - greeting.right, closeTo(5, 0.5));
      expect(greeting.width, greaterThan(card.width));
      expect(card.left, closeTo(20, 0.5));
    },
  );
}
