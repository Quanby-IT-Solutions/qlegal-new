// MQA-3 (PAL-178), 2026-10-29: the list kept saying "You're offline" after the connection
// came back.
//
// Walked on the emulator: airplane mode on with Requests open, then off. The app-wide
// banner went away within the monitor's recheck, but the list stayed on its stale rows
// with the "You're offline" card and its Try again, on a phone that was online, until the
// user pressed Try again. The list fetched only on its first build, on pull to refresh and
// on that button; nothing told it the connection had returned.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';

import '../../core/shell/in_memory_secure_store.dart';

void main() {
  late _Switch probe;
  late _Source source;
  late ConnectivityMonitor monitor;
  late ProviderContainer container;

  setUp(() {
    probe = _Switch();
    source = _Source();
    monitor = ConnectivityMonitor(
      probe: probe,
      recheckInterval: const Duration(hours: 1),
    );
    container = ProviderContainer(
      overrides: [
        documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
        documentSourceProvider.overrideWithValue(source),
        connectivityMonitorProvider.overrideWithValue(monitor),
        isEmailUnconfirmedProvider.overrideWithValue(false),
      ],
    );
    addTearDown(container.dispose);
  });

  Future<DocumentList> settled() async {
    for (int i = 0; i < 20; i++) {
      await Future<void>.delayed(Duration.zero);
    }
    return container.read(documentListControllerProvider).requireValue;
  }

  test('a stale list fetches again when the connection returns', () async {
    // Offline from the start: the first fetch fails and the list is stale.
    source.online = false;
    probe.reachable = false;
    container.listen(documentListControllerProvider, (_, _) {});
    await container.read(documentListControllerProvider.future);
    await monitor.reportPossibleLoss();
    expect((await settled()).isStale, isTrue);
    final int callsWhileOffline = source.calls;

    // The connection returns; nobody presses anything.
    source.online = true;
    probe.reachable = true;
    await monitor.check();

    final DocumentList after = await settled();
    expect(source.calls, greaterThan(callsWhileOffline));
    expect(after.isStale, isFalse);
    expect(after.documents.single.id, 'apt-1');
  });

  test(
    'a fresh list is not fetched again just because the banner cleared',
    () async {
      source.online = true;
      container.listen(documentListControllerProvider, (_, _) {});
      await container.read(documentListControllerProvider.future);
      expect((await settled()).isStale, isFalse);
      final int calls = source.calls;

      probe.reachable = false;
      await monitor.reportPossibleLoss();
      probe.reachable = true;
      await monitor.check();
      await settled();

      expect(source.calls, calls);
    },
  );
}

class _Source implements DocumentSource {
  bool online = true;
  int calls = 0;

  @override
  Future<DocumentList> fetch() async {
    calls++;
    if (!online) {
      return const DocumentList(documents: <DocumentSummary>[], isStale: true);
    }
    return DocumentList(
      documents: const <DocumentSummary>[
        DocumentSummary(
          id: 'apt-1',
          title: 'Deed of Sale',
          status: PlainStatus.waitingForNotary,
          kind: DocumentRowKind.appointment,
        ),
      ],
      retrievedAt: DateTime(2026, 10, 29),
    );
  }
}

class _Switch implements ConnectivityProbe {
  bool reachable = true;

  @override
  Future<bool> isReachable() async => reachable;

  @override
  Future<Reachability> probe() async =>
      reachable ? Reachability.reachable : Reachability.deviceOffline;
}
