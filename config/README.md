<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains the generated settings schema and defaults files
                    in config/ and how to regenerate them.
  Requirements:     None
  Associated Files: chromatarium.schema.json, chromatarium.config.json,
                    ../crates/chromatarium-config/src/settings.rs, ../docs/ARCHITECTURE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# config/

Default settings and the rules they must follow. Both files are **generated** from `crates/chromatarium-config/src/settings.rs`; don't edit them by hand.

| File | What it is |
|---|---|
| `chromatarium.schema.json` | JSON Schema for settings files: every setting's type, allowed values, default and description. The web app's settings editor is generated from it, and editors such as VS Code use it for autocomplete. |
| `chromatarium.config.json` | Every default value, with a `$schema` reference to the file above. |

## Regenerating after changing a setting

```bash
cargo run -p chromatarium-cli -- config schema --output config/chromatarium.schema.json --force
cargo run -p chromatarium-cli -- config init --file config/chromatarium.config.json --force
```

Tests in `chromatarium-config` and the CLI fail until both files match the code, so they can never drift.

## Your own settings

A settings file only needs the settings you change; everything else uses the defaults. For example:

```json
{ "ui": { "layout": "studio", "theme": "dark" } }
```

Personal overrides go in `chromatarium.local.json`, which Git ignores. See the Configuration section of `docs/ARCHITECTURE.md` for how layers combine.
