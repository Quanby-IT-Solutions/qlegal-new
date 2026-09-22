import 'package:awesome_snackbar_content/awesome_snackbar_content.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/shared/widgets/app_text_field.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.initialEmail = ''});

  /// The address to open with, carried from ONB-5's duplicate routing.
  ///
  /// **ONB-5 AC 3 has always passed this and this screen has always ignored it.**
  /// `YourEmailRoute.onSignInWith` navigates to `/login?email=…` so the user is not asked to
  /// retype what they just typed in order to be told they had typed it before — which is the
  /// part that makes a duplicate feel like a telling-off (`WN-089`).
  final String initialEmail;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _emailController = TextEditingController(
    text: widget.initialEmail,
  );
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _busyWithGoogle = false;

  /// Set once the server has told us it has no Google provider (`QA-AUTH-1 F2`).
  ///
  /// Withdrawing the control matters as much as the sentence beside it: a message saying
  /// the route is unavailable, printed under a button still offering that route, reads as a
  /// transient error and invites the retry SF-26 forbids. Held for the session rather than
  /// persisted, because the answer belongs to the deployment and can change under us.
  bool _googleProviderMissing = false;

  /// Signs in with Google, or says nothing at all when the user backs out.
  ///
  /// **Cancelling is silent by design.** Opening the account sheet and changing your mind
  /// is an ordinary thing to do; reporting it as an error would tell the user something
  /// went wrong when nothing did.
  Future<void> _handleGoogleSignIn() async {
    // The keyboard goes before Google's sheet arrives, not after we navigate.
    //
    // Nothing in this feature ever dropped focus. Tapping the Google button with the email
    // or password field focused left the field focused underneath the native account
    // sheet, and the user landed on Home with a keyboard and no text field to dismiss it
    // with — the only way out was to focus something else on the next screen. Unfocusing
    // here rather than beside `context.go` covers the cancel path too, which returns to
    // this screen and has no more use for the keyboard either.
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => _busyWithGoogle = true);
    final GoogleIdentity identity = await ref
        .read(googleIdentityProviderProvider)
        .identify();
    if (!mounted) return;

    switch (identity) {
      case GoogleIdentityCancelled():
        setState(() => _busyWithGoogle = false);
      case GoogleIdentityUnavailable():
        setState(() => _busyWithGoogle = false);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
      case GoogleIdentityToken(:final String idToken):
        try {
          final Session session = await ref
              .read(authClientProvider)
              .exchangeGoogleIdToken(idToken);
          await ref.read(sessionControllerProvider).adopt(session);
          // Signing in is proof this device has an account holder (`WN-121`).
          await ref
              .read(onboardingStateProvider.notifier)
              .markAccountEstablished();
          if (!mounted) return;
          setState(() => _busyWithGoogle = false);
          context.go(AppRoutes.home);
        } on Object catch (error) {
          // Google minted a token and **our server** refused it — a different failure from
          // Google refusing to mint one, and until `WN-168` both said the same sentence to
          // the user and nothing to the log. Usually GOOGLE_CLIENT_ID on the backend not
          // matching the Web client the app sends as serverClientId.
          QDiagnostics.debugPrint(
            '[google] Google issued a token and the server rejected it: $error',
          );
          if (!mounted) return;
          // A server with no Google provider answers 404; a server that has one and
          // refused this token answers 500. Only the first is permanent, so only the
          // first withdraws the control and changes the sentence.
          final bool permanent = isSocialProviderUnavailable(error);
          setState(() {
            _busyWithGoogle = false;
            if (permanent) _googleProviderMissing = true;
          });
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                permanent
                    ? context.l10n.signInWithGoogleNotSupported
                    : context.l10n.signInWithGoogleUnavailable,
              ),
            ),
          );
        }
    }
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  bool _busy = false;

  /// Signs in through **AUTH-1**, which is the app's only session (`WN-107`).
  ///
  /// This used to call the template's `AuthState`, which kept a second, cookie-backed
  /// record of being signed in. The router then had two sources of truth to reconcile, and
  /// every operation that had to keep them in step became its own defect: `WN-094` locked
  /// users out by reading the wrong one, `WN-106` failed to sign them out by clearing the
  /// other. There is one now, and D-02 always said which it should be.
  /// The last refusal, shown **on the form** rather than in a passing overlay.
  ///
  /// A `SnackBar` was the only report of a failed sign-in, and three separate reports said
  /// no error appeared at all (`WN-125`). It renders correctly in a widget test, which is
  /// exactly why the tests never caught this: `find.text` sees a widget in the tree whether
  /// or not the user could ever have seen it. On a phone the overlay is transient, floats
  /// at the bottom where the keyboard and FND-4's help affordance both sit, and is gone
  /// before a user who was looking at the password field looks down.
  ///
  /// SF-08 and FR-GEN-05 both already asked for this: the explanation belongs beside the
  /// control that caused it, not in something the user has to catch.
  String? _failureTitle;
  String? _failureBody;

  Future<void> _handleSignIn() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _busy = true;
      _failureTitle = null;
      _failureBody = null;
    });
    Object? failed;
    try {
      final Session session = await ref
          .read(authClientProvider)
          .issue(
            email: _emailController.text.trim(),
            password: _passwordController.text,
          );
      await ref.read(sessionControllerProvider).adopt(session);
      // Signing in is proof this device has an account holder (`WN-121`).
      await ref.read(onboardingStateProvider.notifier).markAccountEstablished();
    } on Object catch (error) {
      failed = error;
    }
    if (!mounted) return;
    setState(() => _busy = false);

    if (failed != null) {
      if (!context.mounted) return;

      // FND-6. This screen previously showed the server's own `message` field, then the
      // HTTP status line, then a stringified exception — all three of the things
      // FR-GEN-05 prohibits, on the app's sign-in screen. The shell now types the failure
      // once and the words come from the catalogue.
      final QFailure failure = FailureMapper.map(failed);
      final FailureCopy copy = FailureCopy.of(context.l10n, failure);

      // **A 401 here is a wrong password, not an expired session** (`WN-122`).
      //
      // The shell maps 401 to `unauthorized`, whose copy is "we signed you out after a
      // while away — your progress is saved". That is right almost everywhere and wrong on
      // the one call that *creates* a session: nothing can have expired, and a user who
      // mistyped their password was told something that had not happened, about a session
      // they did not have. Three attempts read as no error handling at all.
      //
      // Decided by the call, not by the server's code: any 401 from sign-in means the
      // credentials were refused.
      //
      // **And it cannot say which credential was wrong** (`WN-123`). Verified against the
      // running server: a wrong password, an address with no account, and an address whose
      // account has no password all answer the identical `401 INVALID_EMAIL_OR_PASSWORD`.
      // That is deliberate on Better Auth's part and right for this product — an app that
      // said "no account with that email" would let anyone test addresses to learn who
      // holds one, and for a notarisation service that discloses who is using legal
      // services. The message covers both without choosing.
      final bool wrongCredentials = failure.kind == FailureKind.unauthorized;

      // A 429 is not an outage. FND-6 carries it as `server` **with a `retryAfter`**, which
      // is the only thing separating "we are busy" from "we are broken" — the same test
      // AUTH-3's recovery screen makes. Without it a rate limit read as the server being at
      // fault, and offered a retry that would fail again.
      final bool throttled = failure.retryAfter != null;

      final String title = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledTitle,
        (_, true) => context.l10n.signInWrongCredentialsTitle,
        _ => copy.title,
      };
      final String message = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledBody,
        (_, true) => context.l10n.signInWrongCredentialsBody,
        // Everything else is FND-6's to describe, support code and all, because those
        // failures genuinely are about the server.
        _ => '${copy.body}\n${copy.supportCode}',
      };

      setState(() {
        _failureTitle = title;
        _failureBody = message;
      });
    } else {
      final AppL10n l10n = context.l10n;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            elevation: 0,
            behavior: SnackBarBehavior.floating,
            backgroundColor: Colors.transparent,
            content: AwesomeSnackbarContent(
              title: l10n.signInSuccessTitle,
              message: l10n.signInSuccessBody,
              contentType: ContentType.success,
            ),
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isLoading = _busy;
    final theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
            // DES-22 (`WN-242`). An email field 1366 points wide is a line the eye has to
            // travel, and the address it holds is thirty characters.
            child: QReadableWidth(
              child: Form(
                key: _formKey,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // **The brand, not a rocket** (`WN-133`). This screen shipped as Turbo
                    // Template scaffolding and still led with `Icons.rocket_launch_rounded`
                    // — a startup-launch metaphor on the sign-in page of a notarial service.
                    // `BrandAssets.lockup` was declared, shipped at all three densities and
                    // asserted by ONB1-T01, and rendered by nothing: the app's own identity
                    // was in the bundle and on no screen.
                    // **`QBrandLockup`, not a bare `Image`** (`WN-138`). `WN-133` added the
                    // asset directly here, which was one screen doing for itself what the
                    // brand widget does for every screen — and when the dark appearance was
                    // approved, only the widget learned that the supplied lockup is dark ink
                    // and needs its own ground. A second copy would have stayed invisible.
                    //
                    // Described rather than decorative (DES-11, SF-30): it names which app
                    // is asking for a password, which is worth announcing on the one screen
                    // where a credential is about to be typed.
                    // Centred: this column stretches its children, and the lockup's dark
                    // backing hugs the artwork rather than filling the row.
                    Center(
                      child: QBrandLockup(
                        height: AppSizing.brandLockupHeight,
                        semantics: QImageSemantics.informative(l10n.appTitle),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxl),
                    Text(
                      l10n.signInTitle,
                      style: theme.textTheme.headlineLarge?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: theme.colorScheme.onSurface,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      l10n.signInSubtitle,
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: AppSpacing.huge),
                    AppTextField(
                      controller: _emailController,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.email],
                      labelText: l10n.onbEmailLabel,
                      prefixIcon: const Icon(Icons.email_outlined),
                      // ONB-5's words for the same field, rather than a second vocabulary for
                      // the same mistake on a different screen.
                      validator: (value) {
                        if (value == null || value.trim().isEmpty) {
                          return l10n.onbEmailErrorEmpty;
                        }
                        if (!value.contains('@')) {
                          return l10n.onbEmailErrorIncomplete;
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 12),
                    AppTextField(
                      controller: _passwordController,
                      obscureText: _obscurePassword,
                      textInputAction: TextInputAction.done,
                      autofillHints: const [AutofillHints.password],
                      labelText: l10n.signInPasswordLabel,
                      prefixIcon: const Icon(Icons.lock_outlined),
                      suffixIcon: IconButton(
                        // SF-30 / FR-GEN-08 — an icon-only control carries no text, so
                        // without this a screen reader announces "button" and nothing else.
                        // ONB-5 solves the same problem with a labelled text button; this
                        // screen is an icon, so the label travels as the tooltip, which is
                        // what `IconButton` exposes to semantics.
                        tooltip: _obscurePassword
                            ? l10n.onbPasswordShow
                            : l10n.onbPasswordHide,
                        icon: Icon(
                          _obscurePassword
                              ? Icons.visibility_off
                              : Icons.visibility,
                        ),
                        onPressed: () {
                          setState(() {
                            _obscurePassword = !_obscurePassword;
                          });
                        },
                      ),
                      // **Eight, not six** (`WN-133`). Verified against the running backend:
                      // seven characters answers `PASSWORD_TOO_SHORT`, eight succeeds. The
                      // screen accepted six, so the field said a password was fine and the
                      // server then refused it — the client validating to a rule the server
                      // does not have is worse than not validating, because it teaches the
                      // user a boundary that is not real.
                      validator: (value) {
                        if (value == null || value.isEmpty) {
                          return l10n.signInPasswordRequired;
                        }
                        if (value.length < 8) {
                          return l10n.signInPasswordTooShort;
                        }
                        return null;
                      },
                      onFieldSubmitted: (_) => _handleSignIn(),
                    ),
                    const SizedBox(height: 32),
                    if (_failureTitle != null &&
                        _failureBody != null) ...<Widget>[
                      _SignInProblem(
                        title: _failureTitle!,
                        body: _failureBody!,
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    // **The design system's button, not the template's** (DES-28). `AppButton`
                    // came from the Flutter starter: it has one shape, no variants, no
                    // disabled reason and no loading label, so this screen could not express
                    // a primary and an alternative — and SF-08 and SF-30 both go unanswered
                    // by a control that cannot say why it is unavailable or what it is doing.
                    QButton.primary(
                      label: l10n.signInAction,
                      onPressed: isLoading ? null : _handleSignIn,
                      isLoading: isLoading,
                      loadingLabel: l10n.shellLoadingLabel,
                      disabledReason: isLoading ? l10n.shellLoadingBody : null,
                      analyticsAction: 'sign_in',
                    ),
                    // WIR-26 — Google sign-in, **only when this build is configured**.
                    //
                    // Not a convenience: the backend refuses a guest without a linked Google
                    // account before they may join a notarial session (`WN-090`), so for a
                    // guest this is the way in rather than a shortcut. An unconfigured build
                    // draws nothing — a control that cannot succeed is the defect `WN-089`
                    // removed from this same screen.
                    if (AppConfig.isGoogleSignInConfigured &&
                        !_googleProviderMissing) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      // **Separated, because they are two different ways in and not two
                      // steps.** Stacked flush against each other the second control reads
                      // as "and then this"; a rule with a word in it is the conventional way
                      // to say "or instead".
                      _OrDivider(label: context.l10n.signInOrDivider),
                      const SizedBox(height: AppSpacing.md),
                      // **Secondary, not a second primary** (DES-28: "at most one per
                      // screen"). This was the same `AppButton` as Sign in, in the same
                      // royal purple at the same weight, so the screen offered two equally
                      // dominant actions and made the user choose which was the real one.
                      // Email and password is the path most people are on; Google is the
                      // alternative beside it.
                      // Google's own button, used as supplied. See `GoogleSignInButton`
                      // for why this is not a `QButton` carrying their logo.
                      Center(
                        child: GoogleSignInButton(
                          onPressed: _busyWithGoogle
                              ? null
                              : _handleGoogleSignIn,
                          isLoading: _busyWithGoogle,
                          semanticLabel: l10n.signInWithGoogle,
                          loadingLabel: l10n.shellLoadingLabel,
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.md),
                    // AUTH-3 AC 1 — recovery is one tap from here, plainly labelled, and
                    // above the sign-up line rather than below it: someone who cannot get in
                    // is not looking for a way to make a second account, and the TOR names
                    // lost access as a top senior-support driver. The same words as the
                    // screen it opens, so the user can see they arrived where they meant to.
                    Center(
                      child: QTapTarget(
                        child: TextButton(
                          onPressed: () => context.push(AppRoutes.recovery),
                          child: Text(context.l10n.recoveryEntry),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    // **A `Wrap`, not a `Row`.** As a Row this overflowed by 227pt at the
                    // smallest supported width — the prompt and the action were laid out at
                    // their natural sizes with nothing allowed to give, so the content was
                    // cut off rather than reflowed (`WN-097`). Wrapping also survives the
                    // 200% text scale SF-13 requires, where a Row would only overflow
                    // further.
                    Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          l10n.signInNoAccountPrompt,
                          // `onSurfaceVariant` is the token for supporting copy. The alpha
                          // this replaces was `onSurface` at 60%, which is the same idea
                          // expressed as an arithmetic operation on a colour the scheme
                          // already provides a muted partner for — and it lands differently
                          // in the dark theme, where the scheme's own pairing is tuned and a
                          // faded one is not (SF-06).
                          style: theme.textTheme.bodyLarge?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        QButton.tertiary(
                          // **Onboarding is how a QLegal account is made** — there is no
                          // separate registration form. The one that used to be here was the
                          // Flutter template's, and it created an account outside Annex A
                          // entirely (`WN-096`).
                          //
                          // **Screen 3, not screen 1** (`WN-112`).
                          //
                          // Annex A's first two screens are orientation — what the app is,
                          // and how notarisation works. Somebody who reached the *sign-in*
                          // screen and asked to make an account has already found the app;
                          // showing them the introduction again is asking them to sit through
                          // a tour of a building they are standing in.
                          //
                          // Screen 3 is where it starts instead, and it is the earliest screen
                          // that can be: the intent it collects decides whether identity
                          // verification happens at all (`explore` defers it) and where screen
                          // 10 hands the user off. Skipping it would put ONB-8's camera in
                          // front of somebody who only wanted to look.
                          //
                          // **Both pieces of state are cleared first, or this does nothing.**
                          // `hasCompletedOnboarding` is a *device* flag and is set for anyone
                          // looking at this screen, so rule 2 would bounce the navigation
                          // straight back to sign-in (`WN-111`) — and the stored resume point
                          // would jump a fresh signup to the previous account's furthest step.
                          onPressed: () async {
                            await ref
                                .read(onboardingStateProvider.notifier)
                                .resetOnboarding();
                            await ref
                                .read(onboardingProgressStoreProvider)
                                .clearAll();
                            if (context.mounted) {
                              // **Pushed, so backing out returns here.** `go` replaced the
                              // stack, which left screen 3 with nothing behind it — and its
                              // back button then walked to screen 1's "Let's get started", a
                              // screen for people opening the app for the first time. Somebody
                              // who tapped "Sign Up" on the sign-in screen is not one of them.
                              context.push(AppRoutes.chooseOption);
                            }
                          },
                          label: l10n.signInCreateAccountAction,
                          analyticsAction: 'sign_up_from_sign_in',
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Why a sign-in was refused, on the form and staying there (`WN-125`).
///
/// A live region, so a screen reader announces it when it appears — the criterion FND-4's
/// a11y gate makes of anything that reports an outcome. It stays until the next attempt,
/// which is the difference from the overlay it replaces: a user who looks back at the
/// screen after the keyboard closes still finds out what happened.
class _SignInProblem extends StatelessWidget {
  const _SignInProblem({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final ColorScheme colors = Theme.of(context).colorScheme;
    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: colors.errorContainer,
          borderRadius: AppRadius.mdAll,
          border: Border.all(color: colors.error, width: AppSizing.borderWidth),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(
              Icons.error_outline,
              color: colors.onErrorContainer,
              size: AppSizing.iconSm,
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    title,
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: colors.onErrorContainer,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    body,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: colors.onErrorContainer,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A labelled rule between two alternatives.
///
/// **Decorative, and hidden from assistive tech.** The word "or" between two named
/// controls tells a sighted reader they are alternatives; read aloud between "Sign in,
/// button" and "Continue with Google, button" it is a loose syllable with nothing to
/// attach to. The controls already announce themselves (SF-30).
class _OrDivider extends StatelessWidget {
  const _OrDivider({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Widget rule = Expanded(
      child: Divider(color: theme.colorScheme.outlineVariant),
    );

    return ExcludeSemantics(
      child: Row(
        children: <Widget>[
          rule,
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          rule,
        ],
      ),
    );
  }
}
