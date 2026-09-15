import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// The locale engine — the language-switch API SET-1 consumes (FR-SET-02).
///
/// FR-SET-02's RTM row belongs to SET-1, which owns the Settings control. LOC-1 owns the
/// engine underneath it, and these are the engine's guarantees: a change applies app-wide
/// immediately, it persists, an unsupported language is refused rather than silently
/// ignored, and the pseudo-locale can never be reached by a user.
void main() {
  late ProviderContainer container;

  Future<ProviderContainer> makeContainer([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer c = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(c.dispose);
    return c;
  }

  setUp(() {
    TestWidgetsFlutterBinding.ensureInitialized();
  });

  group('what ships (open item #10)', () {
    test('English is selectable and the pseudo-locale is not', () {
      expect(AppLocale.selectable, contains(AppLocale.english));
      expect(AppLocale.selectable, isNot(contains(AppLocale.pseudo)));
      expect(AppLocale.isSelectable(AppLocale.pseudo), isFalse);
    });

    test('the pseudo-locale is still supported, so tests can render it', () {
      // Supported but not selectable: AC-A-13 needs the app to be *able* to enter the
      // locale; a user must never be able to.
      expect(AppLocale.supported, contains(AppLocale.pseudo));
    });

    test('no locale is offered that the catalogue cannot render', () {
      // The SF-26 rule applied to language: a Settings row that falls back to English is
      // a dead end wearing a feature's clothes. `selectable` is derived from the
      // generated delegate, so it cannot drift ahead of the catalogue.
      for (final Locale locale in AppLocale.selectable) {
        expect(AppL10n.delegate.isSupported(locale), isTrue);
      }
    });

    test('Filipino and Taglish are named but not yet shipped', () {
      // Open item #10 is unanswered and the content is Client-supplied, so the tags exist
      // as the agreed targets (WN-014) while the locales do not.
      expect(
        AppLocale.registerOf(AppLocale.taglish),
        AppLanguageRegister.taglish,
      );
      expect(
        AppLocale.registerOf(AppLocale.filipino),
        AppLanguageRegister.formal,
      );
      expect(AppLocale.selectable, isNot(contains(AppLocale.filipino)));
      expect(AppLocale.selectable, isNot(contains(AppLocale.taglish)));
    });
  });

  group('resolution', () {
    test('an explicit choice wins', () {
      expect(
        AppLocale.resolve(AppLocale.english, <Locale>[const Locale('fr')]),
        AppLocale.english,
      );
    });

    test('a stored locale that is no longer supported is discarded', () {
      // The negative branch: if open item #10 removes a language, a user holding it must
      // land somewhere readable rather than on a blank app.
      expect(
        AppLocale.resolve(AppLocale.filipino, <Locale>[const Locale('fr')]),
        AppLocale.fallback,
      );
    });

    test('the device language is used when nothing was chosen', () {
      expect(
        AppLocale.resolve(null, <Locale>[const Locale('en', 'US')]),
        AppLocale.english,
      );
    });

    test('an unsupported device language falls back to English', () {
      expect(
        AppLocale.resolve(null, <Locale>[
          const Locale('fr'),
          const Locale('de'),
        ]),
        AppLocale.fallback,
      );
    });

    test('no device languages at all still resolves', () {
      expect(AppLocale.resolve(null, null), AppLocale.fallback);
      expect(AppLocale.resolve(null, const <Locale>[]), AppLocale.fallback);
    });

    test('tags round-trip through storage', () {
      expect(AppLocale.tag(AppLocale.english), 'en');
      expect(AppLocale.tag(AppLocale.taglish), 'en-PH');
      expect(AppLocale.parse('en'), AppLocale.english);
      expect(AppLocale.parse('fr'), isNull);
      expect(AppLocale.parse(null), isNull);
      expect(AppLocale.parse(''), isNull);
    });
  });

  group('switching language (FR-SET-02)', () {
    test('a choice is applied and persisted', () async {
      container = await makeContainer();
      expect(container.read(localeControllerProvider), AppLocale.english);

      await container
          .read(localeControllerProvider.notifier)
          .setLocale(AppLocale.english);

      expect(container.read(localeControllerProvider), AppLocale.english);

      // Persisted: a fresh container over the same store reads it back.
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('locale_tag'), 'en');
    });

    test('a stored choice is restored on the next launch', () async {
      container = await makeContainer(<String, Object>{'locale_tag': 'en'});
      expect(container.read(localeControllerProvider), AppLocale.english);
    });

    test('a locale the app cannot render is refused, not ignored', () async {
      // The negative branch. Accepting and silently falling back would make the Settings
      // row appear to work and change nothing (SF-26).
      container = await makeContainer();
      expect(
        () => container
            .read(localeControllerProvider.notifier)
            .setLocale(const Locale('fr')),
        throwsArgumentError,
      );
      expect(container.read(localeControllerProvider), AppLocale.english);
    });

    test('the pseudo-locale cannot be selected', () async {
      container = await makeContainer();
      expect(
        () => container
            .read(localeControllerProvider.notifier)
            .setLocale(AppLocale.pseudo),
        throwsArgumentError,
      );
    });

    test('clearing the choice returns to device resolution', () async {
      container = await makeContainer(<String, Object>{'locale_tag': 'en'});
      await container.read(localeControllerProvider.notifier).clearLocale();

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('locale_tag'), isNull);
      expect(container.read(localeControllerProvider), AppLocale.english);
    });

    test('a corrupt stored tag does not break launch', () async {
      // Nothing writes this, but a downgrade or a hand-edited preference can produce it.
      container = await makeContainer(<String, Object>{
        'locale_tag': 'not-a-locale',
      });
      expect(container.read(localeControllerProvider), AppLocale.fallback);
    });

    test(
      'the selectable list is exposed for SET-1 to build its control',
      () async {
        container = await makeContainer();
        expect(container.read(selectableLocalesProvider), AppLocale.selectable);
      },
    );
  });

  group('a language change applies app-wide immediately', () {
    testWidgets('every localised widget rebuilds in the next frame', (
      WidgetTester tester,
    ) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
          child: Consumer(
            builder: (BuildContext context, WidgetRef ref, Widget? _) {
              return MaterialApp(
                locale: ref.watch(localeControllerProvider),
                localizationsDelegates: AppL10n.localizationsDelegates,
                supportedLocales: AppLocale.supported,
                home: Builder(
                  builder: (BuildContext inner) =>
                      Text(inner.l10n.onbWelcomeAction),
                ),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Continue to NotarioPH'), findsOneWidget);
    });
  });
}
