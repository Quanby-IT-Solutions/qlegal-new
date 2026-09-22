import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../shell/in_memory_secure_store.dart';

class _Auth implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Session _live() => Session(
  accessToken: 'a',
  refreshToken: 'r',
  expiresAt: DateTime.now().add(const Duration(hours: 4)),
  accountReference: 'acct_1',
);

int _listBuilds = 0;

class _CountingList extends DocumentListController {
  @override
  Future<DocumentList> build() async {
    _listBuilds++;
    return const DocumentList(documents: <DocumentSummary>[], isStale: false);
  }
}

/// WIR-7 — the sign-in half of the sign-out purge (found by `QA-AUTH-2`).
///
/// Both user-scoped providers are kept alive. Without this, a session that expired and was
/// signed in again came back to Home holding the previous session's answers, so no request
/// went to the server and nothing could be refused.
void main() {
  late SessionController session;
  late ProviderContainer container;
  late int profileBuilds;

  setUp(() {
    _listBuilds = 0;
    profileBuilds = 0;
    final InMemorySecureStore vault = InMemorySecureStore();
    final TokenStore tokens = TokenStore(vault);
    session = SessionController(
      store: tokens,
      client: _Auth(),
      purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
      owner: LocalDataOwner(vault),
    );
    container = ProviderContainer(
      overrides: [
        sessionControllerProvider.overrideWithValue(session),
        currentProfileProvider.overrideWith((Ref ref) async {
          profileBuilds++;
          return null;
        }),
        documentListControllerProvider.overrideWith(_CountingList.new),
      ],
    );
    addTearDown(container.dispose);
    // What `App` does with `ref.watch`: a real listener. A bare `read` is not one, and a
    // provider nobody listens to is paused, so its own `ref.listen` hears nothing.
    container.listen<void>(sessionGainedRefreshProvider, (_, _) {});
  });

  Future<void> settle() => Future<void>.delayed(Duration.zero);

  test('signing in again after an expiry rebuilds both providers', () async {
    await session.adopt(_live());
    await settle();
    container.read(currentProfileProvider);
    container.read(documentListControllerProvider);
    await settle();
    expect(profileBuilds, 1);
    expect(_listBuilds, 1);

    await session.expire();
    await settle();
    // Expiry alone rebuilds nothing: the cached rows are what the offline screen shows.
    container.read(currentProfileProvider);
    container.read(documentListControllerProvider);
    await settle();
    expect(profileBuilds, 1);
    expect(_listBuilds, 1);

    await session.adopt(_live());
    await settle();
    container.read(currentProfileProvider);
    container.read(documentListControllerProvider);
    await settle();
    expect(profileBuilds, 2, reason: 'the previous holder\'s name would stand');
    expect(_listBuilds, 2, reason: 'no request would go to the server');
  });

  test('a session that merely renews does not thrash the providers', () async {
    await session.adopt(_live());
    await settle();
    container.read(currentProfileProvider);
    container.read(documentListControllerProvider);
    await settle();

    // Active to active: the same holder, a fresher token.
    await session.adopt(_live());
    await settle();
    container.read(currentProfileProvider);
    container.read(documentListControllerProvider);
    await settle();
    expect(profileBuilds, 1);
    expect(_listBuilds, 1);
  });
}
