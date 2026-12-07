# Arkhron [D&D5e] — Bastion Manager

Free initial release (0.1.0) for Foundry VTT V14 and D&D5e 5.3.0+. Requires Arkhron Hub 0.8.5 or later.

## Features

- GM creates a named bastion, description, cover image, linked character owners and optional scene.
- Shared bastions may be linked to multiple characters. Journal ownership limits visibility to linked character owners; GMs manage all bastions.
- Dashboard reads native D&D5e facility items, construction and order progress, hirelings and defenders without duplicating or replacing character data.
- Open native character/facility sheets and linked scene from the dashboard.
- English by default; Brazilian Portuguese, Spanish, Russian, German, French and Italian available.
- All launcher controls live in the Arkhron Hub.

## Installation

Manifest: https://raw.githubusercontent.com/DMArkhron/Arkhron-Bastion-Manager/main/module.json

Enable Arkhron Hub and Bastion Manager in a D&D5e world. Open the Hub, click Bastion Manager, then create a bastion as GM. Add facilities in the native character sheet; the dashboard reads those items. This initial release does not reproduce the DMG text, automate orders, perform financial transactions, or advance time.

## Development

`node --test tests/*.test.mjs`

This is an independent, unofficial add-on. D&D and Foundry VTT are trademarks of their respective owners. No paid DMG content is included.
