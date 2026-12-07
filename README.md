# Arkhron [D&D5e] — Bastion Manager

Free release for Foundry VTT V14 and D&D5e 5.3.0+. Requires Arkhron Hub 0.8.5 or later.

## Features

- GM creates a named bastion, description, cover image, linked character owners and optional scene.
- Shared bastions may be linked to multiple characters. Journal ownership limits visibility to linked character owners; GMs manage all bastions.
- Dashboard reads native D&D5e facility items, construction and order progress, hirelings and defenders without duplicating or replacing character data.
- Open native character/facility sheets and linked scene from the dashboard.
- English by default; Brazilian Portuguese, Spanish, Russian, German, French and Italian available.
- All launcher controls live in the Arkhron Hub.

## Installation

Manifest: https://raw.githubusercontent.com/DMArkhron/Arkhron-Bastion-Manager/main/module.json

Enable Arkhron Hub and Bastion Manager in a D&D5e world. Open the Hub, click Bastion Manager, then create a bastion as GM.

### 0.2.0 — Facilities and orders

- Create basic facilities directly or drag a native facility from the Items directory or compendium onto its owner's drop zone.
- Special facilities are limited by the native character level and facility slots.
- Issue available native orders, including construction and enlargement, directly from the facility card. The system handles its normal dialogs, payments and progress. The module does not advance time or reproduce paid DMG content.

## Development

`node --test tests/*.test.mjs`

This is an independent, unofficial add-on. D&D and Foundry VTT are trademarks of their respective owners. No paid DMG content is included.
