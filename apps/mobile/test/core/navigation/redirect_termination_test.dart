import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/navigation/route_registry.dart';

/// The redirect rules must **settle**, from every route and every state.
///
/// `NAV1-T24..T27` is a table of controls somebody thought to write down. This is the
/// property underneath it, checked over every published route rather than the ones anyone
/// remembered: **follow the redirects and you must stop.**
///
/// Three defects this session were a redirect that did not settle — `WN-083` (`/login` sent
/// back to Welcome, whose own control sent the user to `/login`), `WN-111` (Sign Up), and
/// `WN-117` (signed in and pinned to the sign-in screen). Each was reported as "I tap it and
/// nothing happens", which is what a two-step cycle looks like from the outside: the
/// navigation happens and is undone within the frame.
void main() {
  /// The four states a user can be in, as the rules see them.
  const List<({String name, bool done, bool session})> states =
      <({String name, bool done, bool session})>[
        (name: 'first run', done: false, session: false),
        (name: 'mid-onboarding, signed in', done: false, session: true),
        (name: 'onboarded, signed out', done: true, session: false),
        (name: 'onboarded, signed in', done: true, session: true),
      ];

  String? redirectFor(String at, bool done, bool session) => RouteRules.resolve(
    location: at,
    isOnboardingDone: done,
    hasSession: session,
    resume: null,
    resumeApplied: true,
  ).redirect;

  group('NAV1-T28 — every route settles, from every state', () {
    test('following the redirects terminates', () {
      final List<String> loops = <String>[];

      for (final AppRoute route in RouteRegistry.routes) {
        // Parameterised paths are not destinations a redirect can name.
        if (route.path.contains(':')) continue;

        for (final ({String name, bool done, bool session}) state in states) {
          String at = route.path;
          final List<String> walked = <String>[at];

          // Three hops is generous: the rules are meant to place a user in one.
          for (int hop = 0; hop < 4; hop++) {
            final String? next = redirectFor(at, state.done, state.session);
            if (next == null) break; // settled
            if (walked.contains(next)) {
              loops.add(
                '${route.path} (${state.name}) cycles: '
                '${<String>[...walked, next].join(' -> ')}',
              );
              break;
            }
            walked.add(next);
            at = next;
          }
        }
      }

      expect(loops, isEmpty, reason: loops.join('\n'));
    });

    test('and a settled route is genuinely settled', () {
      // Idempotence: if the rules send a user somewhere, arriving there must not move them
      // again. A destination that redirects is a destination nobody can be at.
      final List<String> unstable = <String>[];

      for (final AppRoute route in RouteRegistry.routes) {
        if (route.path.contains(':')) continue;

        for (final ({String name, bool done, bool session}) state in states) {
          final String? next = redirectFor(
            route.path,
            state.done,
            state.session,
          );
          if (next == null) continue;
          final String? after = redirectFor(next, state.done, state.session);
          if (after != null) {
            unstable.add('${route.path} (${state.name}) -> $next -> $after');
          }
        }
      }

      expect(unstable, isEmpty, reason: unstable.join('\n'));
    });
  });
}
