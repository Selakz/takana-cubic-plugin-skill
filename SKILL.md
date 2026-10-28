---
name: takana-cubic-plugin-skill
description: Author TypeScript plugins for the TAKANA³ chart editor. Covers the game's data model (tracks, notes, draft notes, layers, movement) and its mapping to the plugin API, and the plugin manifest (params, meta, apiVersion). The .d.ts files under src/types are the authoritative API reference and must be read directly.
---

# Write TypeScript TAKANA³ Editor Plugin

A TAKANA³ plugin is TypeScript code that extends the chart editor with custom functionality (bulk edits, tooling, validation, etc.). Plugins operate on a live view of the currently loaded chart and can read or modify its data.

This skill explains the concepts you need to write plugins correctly. It does NOT document the API surface — the `.d.ts` files are the authoritative reference. Read them (especially `t3/*.d.ts`) before writing code.

## Prerequisites

The plugin project should be a standard TypeScript project, where all plugin codes under `./src`, each plugin a directory, like `./src/plugin-name`.

package `@selakz/takana-cubic-plugin-interface` must be installed. It provides the `.d.ts` files for documentation and type check.

some core `tsconfig.json` configurations:

- compilerOptions.strict: true
- compilerOptions.experimentalDecorators: true
- types: ["@selakz/takana-cubic-plugin-interface"]

## Verification

Run a TypeScript type check (`tsc --noEmit`) to confirm the code compiles. Do NOT compile to JS unless the user explicitly asks — TAKANA³ compiles the plugin itself.

After completing the code, remember to remind the user to check that the version shown in the editor is the same to installed `@selakz/takana-cubic-plugin-interface` version with its patch value cut. See "ApiVersion" section.

## Game Objects and the API

The game's chart is built from a small set of object types. Regular notes always live on tracks; draft notes are solitary and do not live on a track. The correspondence to the API types:

| Game concept                                         | API types                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| Chart (the whole thing)                              | `ChartSnapshot` — obtained from `ctx.chart`                               |
| Track (轨道, the guide line)                         | `TrackModel` / `TrackSnapshot`                                            |
| Hit note (点按, single tap)                          | `HitModel` / `HitSnapshot`                                                |
| Hold note (长按, press-and-hold)                     | `HoldModel` / `HoldSnapshot`                                              |
| Draft note (草稿, solitary — not on a track)         | `DraftHitModel` / `DraftHoldModel` (+ `Draft*Snapshot`)                   |
| Track movement (how the track moves/width over time) | `TrackEdgeMovement` / `TrackDirectMovement` (+ their `*Wrapper` variants) |
| Movement keyframes                                   | `MoveList`, `MoveItem`, `EaseMoveItem`, `BezierMoveItem`, `Eases`         |
| Layer (groups of tracks)                             | `Layer` interface, reached via `track.layer`                              |
| Tempo map                                            | `BpmListWrapper`, reached via `chart.bpmList`                             |
| Time                                                 | `T3Time` (integer milliseconds; also exposes `second` as seconds)         |

Key relationships to rely on:

- `chart.notes` / `chart.tracks` are live `Set` collections maintained by the engine. Use `has()` for identity checks (`chart.notes.has(note)`).
- Every regular note belongs to exactly one track: `note.track` → `TrackSnapshot`; `track.notes` → the notes on that track (`Iterable<NoteSnapshot>`). Draft notes have no track.
- Colors are normalized RGBA floats in `{r, g, b, a}` (0–1).
- The boundary of the stage's horizontal position is ±4.5, the left and right edge of a track usually do not exceed this range. While the boundary of the screen is ±5, and objects beyond this range will not be visible to the camera.
- Normally, any track should have at least four nodes, two at its start time, two at its end time.

## The Staging Model: Snapshot, Wrapper, Model, commit()

This is the single most important concept for writing correct plugins.

- **Wrapper** (`Wrapper<T>`, e.g. `note.hitType`, `track.id`, `ctx.chartTime`): correspponding to a writable live instance in the editor. If the wrapper is inside `getT3Context().chart`, then **assigning `.value` only STAGES the change** — it does not touch the chart yet; Other wrappers take effect instantly.
- **Snapshot** (`*Snapshot`, e.g. `HitSnapshot`, `TrackSnapshot`): a live view over an existing chart object. Reading from it always reflects the current chart state.
- **`ctx.commit()`**: flushes all staged changes on the main chart into a single undoable operation. **Staged edits will not take effect until a ctx.commit() is called.** Set several values, then call `commit()` once, usually at the end of execute().
- **Model** (`*Model`, e.g. `HitModel`, `TrackModel`, `EaseMoveItem`): pure TypeScript data, constructible with `new`. Editing a model has no effect on the chart. `snapshot.getModel()` returns an independent copy of the snapshot's data.

Only operations related to `ctx.chart` are staged and covered by `commit()`; writes through other API objects are not. See the `.d.ts` comments for each API's behavior.

Typical modification flow:

```ts
const ctx = getT3Context();
for (const note of ctx.chart.notes) {
  note.hitType.value = HitType.Slide;
}
ctx.commit(); // apply all changes as one undoable operation
```

## Event callbacks: T3PluginBase

Most plugins only need to run when the user executes them — in that case, just export a default object with an `execute()` method, which can either be sync or async:

```ts
const plugin = {
  execute = () => {
    const ctx = getT3Context();
    // ...
  },
};
export default plugin;
```

Only extend `T3PluginBase` when the plugin must react to chart events (notes/tracks/nodes being added or removed). It subscribes to those events for you and exposes the context as `ctx`:

```ts
class MyPlugin extends T3PluginBase {
  protected override onNoteAdded(note: NoteSnapshot): void {
    // ...
  }
}
export default new MyPlugin();
```

A plugin that relies on these callbacks should set `isLazy` to `false` in `manifest.json`, otherwise it is not loaded (and not listening) until the first execute — see the manifest section below.

## Plugin Package & manifest.json

A plugin is a directory containing:

- `manifest.json` — plugin metadata, parameter declarations and api version
- `main.ts` — the TypeScript entry point
- other .ts files - for main.ts to refer to if needed
- `dist/main.js` — compiled output (the editor runs `tsc` automatically when sources are newer)

Example `manifest.json`:

```json
{
  "name": { "en": "My Plugin" },
  "description": { "en": "Bulk-edits the chart." },
  "apiVersion": "0.1.0",
  "params": [
    {
      "id": "speed",
      "name": { "en": "Speed" },
      "type": "float",
      "meta": "clamp(0.5, 2.0)"
    },
    {
      "id": "color",
      "name": { "en": "Color" },
      "type": "string",
      "meta": "options(red, green, blue)"
    }
  ],
  "shouldTick": false,
  "isLazy": true,
  "tsEntry": "main.ts",
  "jsEntry": "dist/main.js"
}
```

Field notes:

- `name` / `description` are I18N maps. **In `manifest.json` the keys use the hyphenated form** (`en`, `zh-Hans`, `zh-Hant`, `ja`) — this differs from the runtime TS `I18NString` keys (`en`, `zh_Hans`, `zh_Hant`, `ja`) used by `showHeader` and friends. `en` is required.
- `params` is an array; each param has an `id`, an I18N `name` and a `type` of `string` | `int` | `float` | `bool`. `meta` can be null (see Parameter meta).
- `shouldTick`: if `true` the editor keeps calling the plugin's tick. Set it to `false` to improve performance if the plugin do not contain asynchronous operations.
- `isLazy`: if `true` (the default), the plugin is only loaded on its first execute. Keep it `true` unless the plugin needs `T3PluginBase` event callbacks, in which case set it to `false` so it is loaded (and starts listening) as soon as the editor loads the plugin.
- `tsEntry` / `jsEntry` are usually `main.ts` / `dist/main.js`.

Based on the editor's user base, for all I18N texts (either in manifest or in code), usually completing its English and simplified Chinese localization is enough.

## Parameters

Parameters declared in `manifest.json` can be read at runtime from the global `params` map (`ReadonlyMap<string, Wrapper<any>>`):

```ts
const speed = params.get("speed")!.value as number;
```

Alternatively, it's more suggested to bind a class property to a parameter with the `@Param(key)` decorator, which is more elegant:

```ts
class MyPlugin {
  @Param<number>("speed")
  speed!: number;
}
```

## Parameter meta (edit-panel input widget)

The nullable `meta` string on a param controls the input widget shown in the plugin panel. Spaces are optional anywhere; multiple metas are comma-separated, e.g. `"clamp(6, 9), timing"`.

| meta              | applies to         | effect                                                                                                                                                                                                                                                            |
| ----------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options(...)`    | string, int, float | dropdown instead of a text field. Plain values: `options(1, 2, 3)`; label/value pairs: `options(text1: 1, text2: 2)`. If a label contains `,`, `:` or parentheses, wrap it in single quotes: `options('text, and: (3)': 3)`. Labels cannot contain single quotes. |
| `clamp(min, max)` | int, float         | clamps the typed value. `_` means unbounded: `clamp(-3, _)` or `clamp(_, 3)`.                                                                                                                                                                                     |
| `timing`          | int                | allows some quick time assignment operation in editor. Recommend to include it if the parameter is about time.                                                                                                                                                    |
| `format(str)`     | int, float         | display format, e.g. `format(0.000)`.                                                                                                                                                                                                                             |

## ApiVersion

`apiVersion` in `manifest.json` is a semantic version (starts from `"0.1.0"`) declaring which editor API the plugin targets. Its patch is always `0`.

- Plugins created via the editor get the current version written automatically — you normally don't need to touch it.
- If the user is asking for a plugin from scratch, set the version to the package's version with its patch value cut. For example, if the package's version is `"0.1.x"`, then the apiVersion in manifest should be `"0.1.0"`.

## Authoring Guidance

- Read the `.d.ts` files first; this skill only provides concepts and mapping.
- Prefer reading through snapshots (always live) over `getModel()` copies unless you need an isolated value.
- The `examples/` directory contains simple plugin code you can reference for structure and style.
- When unsure about a value's semantics, check the corresponding `.d.ts` declarations — they are the contract.
