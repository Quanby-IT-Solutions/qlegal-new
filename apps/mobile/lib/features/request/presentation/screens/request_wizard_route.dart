import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

part 'request_wizard_route.g.dart';

/// The wizard's saved answers (SF-25, SF-21).
///
/// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
/// for exactly this reason: a request draft holds the document's name and the names and
/// email addresses of everyone being asked to sign, which is personal data at rest on a
/// device that gets lost.
@Riverpod(keepAlive: true)
class RequestDraftController extends _$RequestDraftController {
  static const String draftId = 'req_wizard';

  @override
  Future<RequestDraft> build() async => RequestDraft.fromDraftValues(
    await ref.read(draftStoreProvider).read(draftId),
  );

  /// Records a change **and persists it immediately**.
  ///
  /// Written on every change rather than on leaving a step: Back is not the only way off
  /// a screen — the app can be backgrounded and killed — and a draft saved only on a
  /// deliberate exit is one that survives exactly the case where it was not needed.
  Future<void> record(RequestDraft draft) async {
    state = AsyncData(draft);
    await ref.read(draftStoreProvider).save(draftId, draft.toDraftValues());
  }

  /// Clears the wizard once the request has been submitted.
  Future<void> clear() async {
    state = const AsyncData(RequestDraft());
    await ref.read(draftStoreProvider).clear(draftId);
  }
}

/// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
/// wizard opens at the first thing still missing rather than wherever the app happened to
/// die.
@riverpod
class RequestStepController extends _$RequestStepController {
  @override
  RequestStep build() => RequestStep.document;

  void goTo(RequestStep step) => state = step;
}

/// REQ-1's route — the destination ONB-3's `notarize` intent has pointed at since ONB-10.
class RequestWizardRoute extends ConsumerWidget {
  const RequestWizardRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<RequestDraft> draft = ref.watch(
      requestDraftControllerProvider,
    );
    final RequestStep step = ref.watch(requestStepControllerProvider);

    return draft.when(
      // FR-GEN-09 — never an unexplained blank, even for the moment a vault read takes.
      loading: () => Scaffold(body: QLoadingView.standard(context)),
      error: (Object _, StackTrace _) => Scaffold(
        body: RequestWizardScreen(
          step: RequestStep.document,
          draft: const RequestDraft(),
          onBack: () => context.go(AppRoutes.home),
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      ),
      data: (RequestDraft value) => Scaffold(
        body: RequestWizardScreen(
          step: step,
          draft: value,
          onBack: () {
            final RequestStep? previous = step.previous;
            if (previous == null) {
              context.go(AppRoutes.home);
              return;
            }
            // Nothing is discarded: the draft is already saved, so going back is only a
            // change of which step is shown (SF-21).
            ref.read(requestStepControllerProvider.notifier).goTo(previous);
          },
          onDraftChanged: (RequestDraft next) =>
              ref.read(requestDraftControllerProvider.notifier).record(next),
          onAdvance: () {
            final RequestStep? next = step.next;
            if (next != null) {
              ref.read(requestStepControllerProvider.notifier).goTo(next);
            }
          },
          // REQ-2 owns payment. Until it registers a route the review step's action is
          // inert rather than faked — the price is still shown, which is what FR-REQ-05
          // requires of this ticket.
          onConfirm: null,
        ),
      ),
    );
  }
}
