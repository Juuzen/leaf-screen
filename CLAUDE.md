# Leaf Screen

Schermo di gioco per il GM su doppio schermo: il Master (`#/master`) comanda, il Display (`#/display`) mostra. Architettura e decisioni: `docs/ARCHITECTURE.md`. Prodotto: `PRODUCT.md`. Stile: `DESIGN.md`.

## Regole del codice

- Codice, commenti e commit in inglese; interfaccia in `src/shared/i18n/locales` (`it` predefinito, `en`): ogni testo nuovo in entrambe.
- Il Master è l'unica fonte di verità. Il Display non contiene regole di gioco.
- `src/domain` è TypeScript puro e non importa altri livelli. I confini tra i livelli sono controllati da Oxlint (`.oxlintrc.json`): non si aggirano con commenti `disable`.
- Gli schemi Zod sono l'unica fonte dei tipi. Tutto ciò che si legge da disco, file o canale passa da uno schema.
- Cambiare un dato salvato richiede una migrazione e un test che parta dal formato vecchio: Dexie (`infra/library/libraryDb.ts`), `localStorage` (`app/store/migrations.ts`), sincronizzazione (`app/sync/protocol.ts`), file `.leaf` (`app/library/transfer`).

## Licenza di Fabula Ultima

L'app è pubblicata secondo la Fabula Ultima Third-Party Tabletop License 1.0 (`docs/licenses/`), che decade alla prima violazione.

- Niente logo, grafica o testo ufficiali, tranne il font dei simboli (`src/fonts/fabula-ultima-icons.otf`): la Style Guide della licenza lo lascia usare in ogni progetto, e il logo "Powered by Fabula Ultima" nella pagina Informazioni, per permesso scritto di Need Games all'autore: non si modifica e non si usa altrove. Dal manuale si usano i termini e, per esteso, solo ciò che ammette la sezione 3.
- Niente nomi o marchi di altri giochi o aziende in app, documenti e materiale promozionale. Restano i crediti imposti dalle licenze dei componenti.
- Gli avvisi (`license` nei testi, README) restano completi. Se cambia ciò che è generato con IA si aggiorna l'avviso.

## Come lavorare

1. **Pensare prima di scrivere.** Dichiarare le ipotesi, mostrare le alternative, chiedere se qualcosa non è chiaro.
2. **Prima la semplicità.** Il minimo codice che risolve il problema: niente funzioni, opzioni o astrazioni non richieste.
3. **Modifiche chirurgiche.** Toccare solo ciò che serve; segnalare il codice morto altrui, non cancellarlo.
4. **Obiettivi verificabili.** Un bug parte da un test che lo riproduce; un refactor ha gli stessi test verdi prima e dopo.

## Skill (`.claude/skills`)

- Processo: `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `requesting-code-review`. Le skill che queste citano ma che non sono qui (worktree, subagent) non si usano.
- Codice: `ponytail` mentre si scrive, `ponytail-review` prima di chiudere una fase.
- Architettura: `codebase-design`, `domain-modeling`, `improve-codebase-architecture`.
- Interfaccia: `impeccable`. Effetti in pixel art: `pixelfx`.
- `caveman` solo se richiesta esplicitamente.

In caso di conflitto: richieste dell'utente, poi questo file, poi i requisiti, poi il processo, poi `ponytail`, poi `impeccable`.

## Versioni

Il lavoro è raccolto in milestone GitHub, e a ogni milestone corrisponde una sola release.

1. La milestone aperta ha il suo branch `release/next`, creato da `main`.
2. Ogni issue ha un branch che parte da `release/next` e torna lì con una PR assegnata alla milestone, senza cambiare la versione.
3. A contenuto completo la milestone è congelata: le issue nuove vanno nella successiva. In `release/next` si aumenta la versione, con `npm version minor --no-git-tag-version` (`patch` per sole correzioni).
4. Una sola PR porta `release/next` in `main`, con una riga `Closes #n` per ogni issue: GitHub le chiude solo quando il codice arriva su `main`. Poi si chiude la milestone e si ricrea `release/next` da `main`.

Lo stato di una issue è un'etichetta: `in progress` mentre ci si lavora, `in release/next` quando la sua PR è unita. Alla release si toglie.

Una correzione urgente va direttamente in `main` con una PR `patch`, poi si unisce `main` in `release/next`.

Ogni PR verso `main` aumenta la versione: la CI lo controlla. Il merge pubblica da solo tag e release desktop: niente tag a mano.

## Controlli prima di ogni push

`npm run format:check && npm run lint && npm run typecheck && npm test && npm run build`
