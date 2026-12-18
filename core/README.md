# Save-where Looks core

This package is the DOM-free, Electron-free TypeScript save layer for Save-where Looks. It accepts only the verified
decrypted JSAV v3 layout (38 + 44 entries); unsupported layouts are refused rather than guessed. It performs text-level
JSON block splices, keeps unknown numeric formatting and trailing padding intact, and verifies the entire document and
every block after a write. No encryption, model hashes, body-skin hashes, save metadata, or real save files are included.

Save-where Looks is an unofficial fan tool and is not affiliated with Rockstar Games or Take-Two Interactive. Back up
your save before using any editor.

The current edits are deliberately limited to the documented complexion hashes and copying one wardrobe slot to another
for the same protagonist. Character swaps are not implemented here. Always work on a copy and keep a separate backup.

Run `npm test` and `npm run typecheck` from this directory.
