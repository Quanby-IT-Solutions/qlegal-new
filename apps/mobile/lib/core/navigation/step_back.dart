import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';

/// Steps back one screen, using the stack when there is one.
///
/// **The way back is a fact, not a reconstruction.** Annex A's screens are reached in more
/// than one order: forward through first-run onboarding, from Settings for a signed-in user
/// whose identity is unverified, and from the sign-in screen's "Sign Up". While every step
/// navigated with `go` — which replaces the stack — each back button had to name a
/// destination, and that name was only right for the path its author had in mind.
///
/// It went wrong twice in the same week. Backing out of ID capture walked a signed-in user
/// onto "What's your email" and then through the whole of onboarding, because `verifyEmail`
/// redirects to `yourEmail` when no address is pending — which is always, for a Google
/// account. And "Sign Up" landed on screen 3, whose back returned to screen 1's "Let's get
/// started", a screen that exists for people opening the app for the first time.
///
/// [fallback] is used only when nothing pushed the current screen, which means the user
/// genuinely walked forward into it during first-run onboarding — the one case where the
/// previous step *is* knowable.
void stepBack(BuildContext context, String fallback) {
  if (context.canPop()) {
    context.pop();
    return;
  }
  context.go(fallback);
}

/// Follows a notification's target (FR-NOT-03): **pushed, unless it is a tab**.
///
/// The centre used `go` for every target, which replaces the stack. A conversation or a
/// document opened from a notification then had nothing beneath it, so Android's Back
/// closed the app (MQA-7, 10/29); the on-screen Back only coped through its own fallback
/// (`WN-263`). Pushing leaves the centre under the page. A tab root is still switched to
/// with `go`: a tab is a place, not a step, and stacking one would put two copies of the
/// shell on the stack.
///
/// Answers when the pushed page closes, so a tap guard holds the card for exactly as long
/// as the page it opened is on top.
Future<void> followDeepLink(BuildContext context, String path) async {
  final Uri uri = Uri.parse(path);
  final String target = uri.path;
  // VD-26: QChat is a tab, but a notification that names a conversation opens that
  // thread, which is pushed so the system Back returns to the centre (MQA-7).
  final bool opensThread =
      target == AppRoutes.messages &&
      uri.queryParameters.containsKey('conversation');
  final bool isTab =
      !opensThread &&
      NavDestination.values.any((NavDestination tab) => tab.route == target);
  if (isTab) {
    context.go(path);
    return;
  }
  await context.push<void>(path);
}
