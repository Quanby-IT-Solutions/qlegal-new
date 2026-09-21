import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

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
