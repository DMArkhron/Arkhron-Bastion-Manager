# Arkhron — Establishment Manager

Experimental edition with declared support for Foundry VTT 13.341 through V14. Runs with any game system. Requires Arkhron Hub 0.8.5 or later. English is the default language. The module also supports Brazilian Portuguese, Spanish, Russian, German, French and Italian.

This branch has its own package ID, `arkhron-establishment-manager`. The original D&D5e Bastion Manager is available in the main branch under its own ID.

## Installation

Paste the branch manifest into Foundry's **Add-on Modules → Install Module**. Enable Arkhron Hub and Establishment Manager in your world. Open **Establishment Manager** from the Arkhron Hub scene controls.

[Branch manifest](https://raw.githubusercontent.com/DMArkhron/Arkhron-Bastion-Manager/hotel-tales-establishments/module.json)

## Manage an establishment

1. Create an inn, village, estate, workshop, farm or a custom establishment. The starter layout is optional. You can use the built-in plan or select an image and a Foundry scene.
2. Open a space on the plan. The GM can drag spaces when layout mode is on, or edit their coordinates and dimensions numerically. Planned spaces have a cost and duration. Operational spaces can earn a configured amount at each service interval.
3. Recruit staff, guards, residents or guests. A Foundry Actor is optional. Assign workers to a space, save production recipes and start a batch. Material costs are paid by the establishment. Each worker can handle one active batch.
4. Advance one period or a number of days. The preview shows the expected construction, batch, service income and event results. Finished batches arrive in stock. Sell a partial quantity or the entire batch from the room or Stock tab.
5. Use the ledger to review income and spending. Schedule events with a due day and optional treasury impact, then resolve or dismiss them when eligible.

Each Journal stores one establishment. It starts private. Its **Visible to players** option shares the property, including its plan, people, stock, ledger and events. The active GM manages changes. Read access does not grant editing access. Actor sheets and Foundry scenes follow their own permissions.

## Walrock construction rules

Open **Construction catalog** directly from the plan toolbar. The built-in catalog has 63 construction options adapted from *Fortresses, Temples, & Strongholds* by Walrock Homebrew. Existing world imports continue to override matching entries, and the importer remains available for other copies of the data. Catalog GP costs use the same numeric amount in the establishment's currency. Construction reserves room points when started. An expansion requires an operational structure, and unique expansions are limited to one per structure. Included rooms open with the main structure and use zero room points. Technology and other narrative prerequisites are confirmed by the GM. Upkeep and 30-day income are reference values. The package includes the adapted construction data and short requirement summaries.

## Hotel Tales bridge

Install and enable your copy of **Hotel Tales — VTT Edition** (module ID `hotel-tales`, backup version 1.0.0). Use the Hotel Tales tab in Establishment Manager.

Use **New from Hotel Tales** in the sidebar to create a fresh establishment with a Hotel Tales floor plan in one step.

- **Import floor plan** brings in a selected Hotel Tales building's named spaces, positions and references to its bundled art. The imported rooms can be rearranged and used for independent production and revenue.
- **Import guests** lets the GM choose which people to add. Existing linked records are skipped. A guest can be promoted to worker, assigned a room and given a Foundry Actor if desired. On the map, live Hotel Tales visitors are shown separately from local assignments.
- Click **Talk** to open a guest's dialogue, or select a compatible room activity to launch its Hotel Tales minigame. These actions run through Hotel Tales itself and depend on its current availability and player setting. **Open Hotel Tales** opens its native interface.
- Optionally link the clock for one establishment. Linking takes a reading of the current Hotel Tales day and period. After time moves there, the active GM reviews and applies the elapsed periods. The recorded source position prevents a repeated import. Each application handles up to 365 days. If the source clock is reset, the GM can reset the link. The branch does not advance the Foundry world clock.
- The Hotel Tales balance and prestige can be viewed by the GM. The two treasuries use separate ledgers. Opening a native minigame or dialogue uses Hotel Tales' own rewards, media and settings.

The bridge reads selected runtime fields and delegates interaction to the installed Hotel Tales API. It uses the installed module's shipped world-map data as a version-specific adapter. This repository distributes Establishment Manager code. Hotel Tales artwork, scripts, assets, keys and campaign data are supplied by each Foundry world or its installed copy.

## Copy an old Bastion Manager record

If the world has Bastion Manager journals, the GM can choose **Copy a Bastion Manager record**. The copy includes day, treasury, manager-side residents and workers, production, finished batches, available history and the optional scene link. The initial stock and in-progress batches go into a generic workshop. Native D&D5e facility items and orders continue to belong to their original Actors.

## Build and verify

`node --test tests/establishment*.test.mjs`

Create the distribution ZIP with the package-root manifest, `scripts/establishment/`, `styles/establishment.css`, `templates/establishment.hbs` and this README. Tests cover the settlement workflow, privacy boundaries, clock replay and the Hotel Tales adapter.

## Uso rápido em português

Abra **Gerenciador de Estabelecimentos** no Arkhron Hub. Crie uma vila ou estalagem, escolha os espaços iniciais e marque a visibilidade se quiser mostrar a gestão aos jogadores. Para integrar ao Hotel Tales, ative-o no mundo e, na aba **Hotel Tales**, importe a planta do edifício e selecione os hóspedes. Para usar o relógio da estalagem, vincule-o e aplique os períodos decorridos depois de conferir a prévia. O caixa do estabelecimento recebe as vendas e os serviços feitos pelo gerenciador.
