# Save-where Looks

Save-where Looks is an original, open-source desktop wizard for experimenting with Lucia and Jason appearance
changes in GTA VI story-mode saves. It is unofficial and is not affiliated with Rockstar Games or Take-Two
Interactive.

**Back up first.** Appearance swaps are experimental. This app never opens encrypted saves and never extracts keys.
Decrypted files must be supplied by the user. The original save is never modified; exports produce a copy.

## Development

```sh
npm install
npm run dev
npm test
npm run build
npm run dist
```

The save parser is isolated in `core/` and uses only synthetic Vitest fixtures. The current catalogue shipped with
the repository is `examples/catalogue.empty.json` and contains no characters or invented hashes. User models and
catalogues are loaded locally; no game models or textures are bundled.

## Safety

- Story mode only.
- Xbox, PS5, and any platform support are limited to verified layouts.
- Unsupported JSAV layouts are refused.
- Exports reparse every block and preserve untouched blocks byte-for-byte.
- Character swaps stay experimental until verified by console loading.

Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage) is retained here because this repository
already contains Save Garage-derived code and notices. Save-where Looks uses its own name and artwork.
