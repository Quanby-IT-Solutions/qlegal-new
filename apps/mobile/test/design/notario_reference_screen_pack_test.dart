import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../support/harness.dart';
import '../support/snapshot_harness.dart';
import 'support/notario_screen_pack_capture.dart';
import 'support/notario_screen_pack_validation.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late SharedPreferences preferences;

  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    preferences = await SharedPreferences.getInstance();
  });

  test('screen pack covers every published route', () {
    final List<NotarioScreenEntry> screens = NotarioScreenManifest.screens(
      preferences,
    );
    // The ENP (notary) appointments tab is not a client screen, and this pack is the
    // client reference. Remove the exemption when a notary pack exists.
    // VD-26's Others tab has no reference frame yet.
    const Set<String> notInClientPack = <String>{'enp_appointments', 'others'};
    expect(
      screens.map((NotarioScreenEntry screen) => screen.routeName).toSet(),
      RouteRegistry.routes
          .map((AppRoute route) => route.name)
          .where((String name) => !notInClientPack.contains(name))
          .toSet(),
    );
  });

  test('manifest filenames are continuously numbered and unique', () {
    final List<String> names = NotarioScreenManifest.screens(
      preferences,
    ).map((NotarioScreenEntry screen) => screen.fileName).toList();
    expect(names.toSet(), hasLength(names.length));
    for (int index = 0; index < names.length; index++) {
      expect(names[index], startsWith('${'${index + 1}'.padLeft(2, '0')}-'));
      expect(names[index], endsWith('-final.png'));
    }
  });

  test('configured output must not already exist', () {
    final Directory parent = Directory.systemTemp.createTempSync(
      'notarioph-output-contract-',
    );
    addTearDown(() => parent.deleteSync(recursive: true));
    final Directory existing = Directory('${parent.path}/pack')..createSync();

    expect(
      () => ScreenPackRunOutput.create(configuredPath: existing.path),
      throwsStateError,
    );
  });

  test(
    'different fresh paths cannot share a current-run evidence namespace',
    () {
      final Directory firstParent = Directory.systemTemp.createTempSync(
        'notarioph-output-first-',
      );
      final Directory secondParent = Directory.systemTemp.createTempSync(
        'notarioph-output-second-',
      );
      addTearDown(() => firstParent.deleteSync(recursive: true));
      addTearDown(() => secondParent.deleteSync(recursive: true));

      final ScreenPackRunOutput first = ScreenPackRunOutput.create(
        configuredPath: '${firstParent.path}/pack',
      );
      final ScreenPackRunOutput second = ScreenPackRunOutput.create(
        configuredPath: '${secondParent.path}/pack',
      );

      expect(first.runId, isNot(second.runId));
    },
  );

  testWidgets(
    'the notifications frame ignores an inherited 80dp primary scroll offset',
    (WidgetTester tester) async {
      await _withTargetPlatform(TargetPlatform.android, () async {
        final ScreenPackRunOutput output = ScreenPackRunOutput.create();
        addTearDown(output.disposeTemporary);
        final ScrollController inherited = ScrollController(
          initialScrollOffset: 80,
        );
        addTearDown(inherited.dispose);
        final List<NotarioScreenEntry> screens = NotarioScreenManifest.screens(
          preferences,
        );
        final NotarioScreenEntry frame53 = screens.singleWhere(
          (NotarioScreenEntry screen) =>
              screen.fileName.endsWith('-settings-notifications-final.png'),
        );
        final File baseline = await captureNotarioScreenPackEntry(
          tester,
          runId: output.runId,
          name: 'settings-notifications-baseline.png',
          outputDirectory: output.directory,
          builder: frame53.builder,
        );
        await SnapshotHarness.verify(
          tester,
          name: 'notario-screen-pack-scroll-seed',
          builder: (_) => PrimaryScrollController(
            controller: inherited,
            child: Builder(builder: frame53.builder),
          ),
          scales: const <double>[1],
          locale: AppLocale.english,
          checkGuardRail: false,
          checkAccessibility: false,
          capture: false,
          surfaceSize: const Size(390, 844),
          chrome: PumpChrome.page,
          capturePadding: EdgeInsets.zero,
        );
        inherited.jumpTo(80);
        await tester.pump();
        final ScrollableState seeded = tester.state<ScrollableState>(
          find.descendant(
            of: find.byKey(const Key('settings-detail-scroll')),
            matching: find.byType(Scrollable),
          ),
        );
        expect(seeded.position.pixels, 80);
        expect(find.byType(QBackControl).hitTestable(), findsNothing);
        expect(tester.getTopLeft(find.byType(QBackControl)).dy, -56);

        final File isolated = await captureNotarioScreenPackEntry(
          tester,
          runId: output.runId,
          name: frame53.fileName,
          outputDirectory: output.directory,
          builder: frame53.builder,
          ancestorPrimaryScrollController: inherited,
        );
        expect(isolated.readAsBytesSync(), baseline.readAsBytesSync());

        final Finder currentScroll = find.descendant(
          of: find.byKey(const Key('settings-detail-scroll')),
          matching: find.byType(Scrollable),
        );
        final ScrollableState current = tester.state<ScrollableState>(
          currentScroll,
        );
        expect(inherited.hasClients, isFalse);
        expect(inherited.positions, isNot(contains(current.position)));
        expect(current.position.pixels, 0);
        expect(find.byType(QBackControl).hitTestable(), findsOneWidget);
        expect(tester.getTopLeft(find.byType(QBackControl)).dy, 24);
      });
    },
  );

  testWidgets('screen pack exports exact English 2x PNG frames', (
    WidgetTester tester,
  ) async {
    final ScreenPackRunOutput output = ScreenPackRunOutput.create(
      configuredPath: Platform.environment['NOTARIO_SCREEN_PACK_DIR'],
    );
    addTearDown(output.disposeTemporary);
    final List<NotarioScreenEntry> screens = NotarioScreenManifest.screens(
      preferences,
    );

    for (final NotarioScreenEntry screen in screens) {
      await captureNotarioScreenPackEntry(
        tester,
        runId: output.runId,
        name: screen.fileName,
        outputDirectory: output.directory,
        builder: screen.builder,
      );
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
    final List<String> names = screens
        .map((NotarioScreenEntry screen) => screen.fileName)
        .toList();
    Future<void> validate() => validateNotarioScreenPack(
      tester,
      directory: output.directory,
      expectedNames: names,
    );
    await validate();
    // The notifications frame, found by its slug rather than its number: inserting a
    // screen earlier in the manifest renumbers everything after it.
    final String notificationsFrame = names.singleWhere(
      (String name) => name.endsWith('-settings-notifications-final.png'),
    );
    await validatePngContainsDarkInk(
      tester,
      file: File('${output.directory.path}/$notificationsFrame'),
      physicalRegion: const Rect.fromLTRB(70, 98, 110, 116),
    );

    final File first = File('${output.directory.path}/${names.first}');
    final File last = File('${output.directory.path}/${names.last}');
    final List<int> firstBytes = first.readAsBytesSync();
    final List<int> lastBytes = last.readAsBytesSync();

    final File unexpected = File('${output.directory.path}/unexpected.png');
    await _expectRejectedMutationRestored(
      mutate: () => unexpected.writeAsBytesSync(const <int>[]),
      restore: () {
        if (unexpected.existsSync()) unexpected.deleteSync();
      },
      validate: validate,
    );

    await _expectRejectedMutationRestored(
      mutate: last.deleteSync,
      restore: () => last.writeAsBytesSync(lastBytes),
      validate: validate,
    );

    await _expectRejectedMutationRestored(
      mutate: () => last.writeAsBytesSync(firstBytes),
      restore: () => last.writeAsBytesSync(lastBytes),
      validate: validate,
    );

    final List<int> nonRgba = List<int>.of(firstBytes)..[25] = 2;
    await _expectRejectedMutationRestored(
      mutate: () => first.writeAsBytesSync(nonRgba),
      restore: () => first.writeAsBytesSync(firstBytes),
      validate: validate,
    );

    await validate();
  });
}

Future<void> _expectRejectedMutationRestored({
  required VoidCallback mutate,
  required VoidCallback restore,
  required Future<void> Function() validate,
}) async {
  Object? rejectionFailure;
  StackTrace? rejectionStack;
  try {
    mutate();
    await expectLater(validate(), throwsStateError);
  } catch (error, stack) {
    rejectionFailure = error;
    rejectionStack = stack;
  } finally {
    restore();
  }

  await validate();
  if (rejectionFailure != null) {
    Error.throwWithStackTrace(rejectionFailure, rejectionStack!);
  }
}

Future<void> _withTargetPlatform(
  TargetPlatform platform,
  Future<void> Function() body,
) async {
  debugDefaultTargetPlatformOverride = platform;
  try {
    await body();
  } finally {
    debugDefaultTargetPlatformOverride = null;
  }
}
