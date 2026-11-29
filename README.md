# Recursive Poker

Heads-up No-Limit Hold'em against procedurally generated bots, with one rule: **no hiding**. Phone-first, fast, with haptics.

**[Download the APK](../../releases/latest)** (Android 8+). Or play in a browser: `./play` and open the printed address.

## How it plays

- **The rule.** No blinds. Every hand each player antes a **% of their own stack**: 1% at the start, +1% every 2 hands up to 5%, then +1% every hand up to 10% (from hand 15). Early hands are deep poker, late hands are a knife fight. The bigger stack pays more, so the leader can never sit back. Every fold costs you, so you have to play bad hands well. Each hand's stake comes from the result of the one before it.
- **Real poker otherwise.** Normal deck, normal rules. Nothing changes the cards or the odds.
- **Match after match.** 12 opponents in a row: challengers, elites, two bosses, and The House last. Bust one and the next sits down.
- **After every match you get two choices: End game or Continue.**
- **Every run is new.** Each opponent is generated on the spot from a style genome (looseness, aggression, bluffing, stickiness, trapping, sizing, 3-bets, shove depth) plus hidden habits: check-raisers, river nits, players whose timing gives them away. Nothing is labelled; you work them out by playing.
- **Bigger opponents.** You always start with 1,000. Elites have 1,200, bosses 1,500, The House 2,400, and bosses shift gears when you take a chunk of their stack.
- **3 lives.** Lose a match and you rematch the same opponent, who remembers how you play. Beating a boss gives a life back.
- **Speed setting.** Turbo, Fast, Normal, Slow, Very slow (on the title screen or ☰ menu).

## Build

The game is vanilla ES modules with no build step. The Android app is a single-Activity WebView wrapper that serves the game from its assets and maps haptics to the real vibrator. It is built with the bare SDK tools, no Gradle:

```sh
android/build.sh          # -> dist/recursive-poker.apk   (DEBUG=1 enables WebView devtools)
```

Needs the Android SDK (build-tools 36, platform android-36) and JDK 17.

## Tests

```sh
node tools/test-eval.mjs  # hand evaluator
node tools/sim2.mjs 200   # difficulty curve of the ladder vs a baseline bot
```
