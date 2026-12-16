import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_library.dart';

import 'fakes.dart';

class TemplatesHarness {
  TemplatesHarness({
    FakeTemplatesClient? client,
    TemplateDraftStore? store,
    this.offline = false,
  }) : client = client ?? FakeTemplatesClient(),
       store = store ?? memoryDraftStore();

  final FakeTemplatesClient client;
  final TemplateDraftStore store;
  final bool offline;
  final List<String> opened = <String>[];
  PickedDocx? pick;

  Future<void> pump(
    WidgetTester tester,
    Widget home, {
    Size size = const Size(390, 2400),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: '/home',
      routes: <RouteBase>[
        GoRoute(
          path: '/home',
          builder: (BuildContext c, GoRouterState s) => home,
        ),
        GoRoute(
          path: AppRoutes.enpUploadForClient,
          builder: (BuildContext c, GoRouterState s) {
            opened.add(s.matchedLocation);
            return const Scaffold(body: Text('upload for client'));
          },
        ),
        GoRoute(
          path: AppRoutes.others,
          builder: (BuildContext c, GoRouterState s) =>
              const Scaffold(body: Text('more')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          templatesClientProvider.overrideWithValue(client),
          templateDraftStoreProvider.overrideWithValue(store),
          requiresConnectionProvider.overrideWithValue(offline),
          docxPickerProvider.overrideWithValue(() async => pick),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }
}

bool richTextContains(Widget w, String s) =>
    w is RichText && w.text.toPlainText().contains(s);

Finder findRich(String s) =>
    find.byWidgetPredicate((Widget w) => richTextContains(w, s));
