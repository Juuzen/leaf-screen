# Architettura

Web app React offline per il GM, su doppio schermo: scene a tutto schermo con musica e testi per i momenti fuori dal combattimento, e uno schermo di battaglia JRPG per Fabula Ultima. Il progetto si chiamava "Fabula Ultima Battle Screen" fino alla fase 9.

## Decisioni di perimetro (v1)

| Tema           | Decisione                                                                                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Regole         | **PV** e soglia di **Crisi** (≤ metà PV max), **PM** tracciati e mostrati. Gli **status** (Lento, Confuso, Debole, Scosso, Furente, Avvelenato) sono **solo visivi**, senza effetti sul calcolo. **PI non gestiti.**                                                                                                           |
| Turni          | Il tracker dell'iniziativa alterna i turni delle due fazioni e guida i giocatori; chi agisce lo sceglie sempre il GM, anche fuori turno.                                                                                                                                                                                       |
| Asset          | Caricati dall'app e salvati in IndexedDB (disponibili offline).                                                                                                                                                                                                                                                                |
| Audio          | Riprodotto dalla finestra **Display**.                                                                                                                                                                                                                                                                                         |
| Sprite         | PNG statici o GIF animate, specchiati via CSS. **Ritratto separato** per lo slot del party.                                                                                                                                                                                                                                    |
| Info nemici    | Nome, status e Crisi/KO sempre visibili (targhetta sul campo) fino a fine battaglia. PV/PM solo se rivelati dal GM, per singolo nemico o tutti insieme. Finestra nemici manuale o automatica (compare quando cambia qualcosa e sparisce dopo X secondi).                                                                       |
| Fase battaglia | **Nessuna** (`idle`): in onda c'è la scena, o il nero. **Manda in onda** un incontro → **Intro**, se ne ha una: campo vuoto finché suona → **In corso**: party e nemici. **Termina battaglia** → **Terminata**: il banner dell'esito, per un tempo impostato. Poi, da sola: tutti via, si torna alla scena di prima o al nero. |
| Lingue         | Codice in inglese, UI localizzata (it di default, en).                                                                                                                                                                                                                                                                         |
| Browser        | Basati su Chromium (Chrome/Edge): necessari per i video `.webm` con canale alpha. In alternativa l'app desktop Electron (fase 10), che usa lo stesso motore.                                                                                                                                                                   |

## Principi

1. **Il Master è l'unica fonte di verità.** Lo stato autorevole vive solo nel Master. Il Display è una proiezione senza logica di gioco.
2. **Il dominio è separato da React.** Le regole sono funzioni TypeScript pure in `src/domain`, testate con Vitest.
3. **Lo stato logico è distinto da quello visivo.** Lo stato logico cambia subito; il Display aggiorna i PV visivi solo al passo `impact` della coreografia.

## Livelli

```
src/
├── domain/        # TS puro: tipi, regole, comandi → nuovo stato + eventi di presentazione
├── app/           # composizione: router, store Zustand (Master), sync
├── infra/         # adapter: BroadcastChannel, IndexedDB (Dexie), audio
├── features/
│   ├── master/    # plancia del GM
│   └── display/   # stage 16:9, sprite, FX, coreografia
└── shared/        # UI comune, i18n
```

Regola di dipendenza: `features → app → domain`; `infra` implementa le interfacce richieste da `app`. `domain` non importa nulla dagli altri livelli.

Dalla fase 18 i confini di `domain`, `shared`, `infra` e `display` sono controllati da Oxlint (`overrides` in `.oxlintrc.json`): un import vietato fa fallire il lint.

## Dominio e store (fase 1)

**Dominio (`src/domain`).** È TypeScript puro e gli schemi Zod sono l'unica fonte dei tipi.

- `Combatant` ha `id`, `name`, `side` (`ally` o `enemy`), `maxHp`, `hp`, `maxMp`, `mp`, `statuses`, `spriteAssetId`, `portraitAssetId`, `flipSprite`, `placement`, `depth` e `revealStats`. `placement` (posizione dei piedi, scala, rotazione) e `depth` (livello di profondità) vengono dal layout della scena; `null` vuol dire formazione automatica.
- `BattleState.presentation` contiene le scelte del GM su cosa vedono i giocatori: la modalità della finestra nemici, il ritardo di auto-nascondi e il flag per rivelare tutti i nemici.
- Si è in **Crisi** quando `0 < hp ≤ floor(maxHp / 2)`. A 0 PV il combattente è **KO** e non conta come in Crisi.
- Gli status (`slow`, `dazed`, `weak`, `shaken`, `enraged`, `poisoned`) sono solo marcatori visivi.
- `applyCommand(state, command)` è un riduttore puro che restituisce `{ ok, state, events }` oppure `{ ok: false, error }`. Non modifica mai l'input.
- I comandi disponibili sono `ADD_COMBATANT`, `UPDATE_COMBATANT`, `REMOVE_COMBATANT`, `MOVE_COMBATANT`, `DAMAGE`, `HEAL`, `SET_HP`, `SPEND_MP`, `RESTORE_MP`, `SET_MP`, `SET_STATUS`, `SET_REVEAL_STATS`, `SET_PRESENTATION`, `SET_BACKGROUND`, `RENAME_BATTLE`, `LOAD_BATTLE`, `PERFORM_ACTION`, `SYNC_UNIT`, `START_ENCOUNTER`, `SET_AUTO_END`, `END_BATTLE`, `RESUME_BATTLE` e `END_ENCOUNTER`. `SYNC_UNIT` porta sui combattenti schierati da una scheda le modifiche fatte in libreria (nome, PV/PM massimi, aspetto), tenendo il numero delle copie ("Goblin 2" → "Orco 2") e limitando PV/PM attuali ai nuovi massimi. `END_BATTLE` mette l'esito (fase 8); `END_ENCOUNTER` toglie tutti dal campo e nasconde di nuovo le informazioni sui nemici.
- Gli eventi (`DAMAGED`, `HEALED`, `CRISIS_ENTERED`, `KNOCKED_OUT`, `REVIVED`…) descrivono cosa è successo. Riportano l'importo effettivamente applicato, cioè senza l'eccesso di danno o di cura. Il Display li userà per la coreografia.

**Store (`src/app/store`).** Usa Zustand (vanilla), un'istanza sola e solo nel Master.

- `dispatch(command)` applica il comando e pubblica un `BattleChange` sul bus `battleStore.changes`, a cui si collega la sincronizzazione. I comandi senza effetto non pubblicano nulla.
- Non c'è annullamento: le operazioni distruttive chiedono conferma (rimuovere un combattente, interrompere una battaglia con una scena) e ogni valore si corregge con un'azione del GM.
- Lo stato della battaglia viene salvato in `localStorage` (`leaf-screen.battle`) ed è versionato: ora è alla v15 e un salvataggio di una versione precedente viene scartato (fase 37). Al ricaricamento viene validato con Zod; se è corrotto viene scartato.
- **Riapertura** (`app/show/session.ts`): battaglia e schermo salvati servono solo alla ricarica della pagina. Una nuova apertura parte pulita, anche dopo un arresto improvviso: prima di disegnare la plancia `openSession` riporta PV e PM del party sulle schede e svuota battaglia e schermo. Le distingue un segno in `sessionStorage`, che sopravvive alla ricarica ma non alla chiusura della finestra. Resta solo l'ultima area andata in onda (`leaf-screen.last-area`), che la Regia riapre.
- **Chiusura a battaglia in corso** (`master/shell/leaveApp.ts`): `beforeunload` chiede conferma. Nel browser la domanda è quella del browser, anche alla ricarica; nell'app desktop è una finestra dell'app, che vale anche per "Riavvia e aggiorna".
- Gli hook per React sono `useBattleStore`, `useBattleActions`, `useCombatants(side)` e `useCombatant(id)`.

## Display statico (fase 2)

- **Stage:** lo spazio logico è 1920×1080. I nemici stanno a sinistra, il party a destra. L'HUD sta in due colonne laterali larghe 340px (`hud/hudLayout.ts`), a 20px dal bordo e centrate in verticale: finestra nemici a sinistra, party a destra. L'area centrale (1200×1080) resta alla scena.
- **Formazioni:** `formationSlots(count, side)` è una funzione pura e testata. `resolveSlots(combatants, side)` la usa per chi non ha un layout e la sostituisce con `placement` dove c'è (vedi [Layout della scena](#layout-della-scena)).
  - Fino a 4 combattenti stanno in una colonna sola; oltre si aggiungono altre colonne, con le righe sfalsate in diagonale.
  - Gli sprite più in basso sono un po' più grandi e vengono disegnati sopra gli altri.
  - I gruppi numerosi vengono compressi per restare nell'area centrale: la formazione automatica non finisce mai sotto le colonne dell'HUD. I layout manuali possono invece usare tutto lo stage.
- **Sprite:** finché non c'è un'immagine si usa un placeholder (una sagoma con l'iniziale). `flipSprite` specchia solo le immagini vere; lo decide il layout della scena (o il toggle nel Dettaglio della plancia), non la scheda.
- **Stati sullo sprite:** in Crisi ha un bagliore rosso pulsante, statico con `prefers-reduced-motion`. Se è KO appare desaturato.
- **Pannello del party (colonna destra):** uno slot per alleato dall'alto in basso, ispirato ai JRPG 2D moderni. Ogni slot contiene:
  - il ritratto come sfondo; se manca si usa lo sprite, e se manca anche quello un placeholder;
  - la targhetta del nome con il tag Crisi/KO;
  - gli status;
  - le barre `PV` e `PM`, con valore e massimo. La barra dei PM compare solo se `maxMp > 0`.

  `partySlotLayout` sceglie altezza e forma degli slot in base al numero di alleati, così la colonna sta sempre nello stage. Fino a 4 alleati gli slot sono **carte** alte 232px con il ritratto come sfondo; con 5 si abbassano. Sotto i 180px (da 6 alleati) diventano **righe compatte**: ritratto in un riquadro a sinistra con gli status sopra, nome e barre a destra, con i valori PV sempre a 24px.

- **Targhette nemici:** sono su un livello sopra tutti gli sprite e mostrano nome, Crisi/KO e status. Restano visibili anche a KO finché il GM non termina la scena (`END_SCENE`).
- **Icone di stato:** sono le stesse ovunque: party, targhette, campo e finestra nemici. Ogni icona è un glifo bianco (Lucide, incluso nel pacchetto) su sfondo colorato. Gli status base (Lento, Confuso, Debole, Scosso) stanno in un **cerchio**, quelli maggiori (Furente, Avvelenato) in un **rombo**. L'ordine è sempre lo stesso (`sortStatuses`), così le icone non si spostano. Crisi e KO restano tag testuali. Tutti e 6 gli status più Crisi stanno su una riga sola.
- **Finestra nemici (colonna sinistra):** è speculare al pannello del party, con carte compatte. Ogni carta ha tre righe fisse:
  1. il nome, con ellissi se è troppo lungo;
  2. le icone di stato e il tag Crisi/KO;
  3. PV e PM come barre sottili affiancate, solo se rivelati (`revealStats` sul singolo nemico oppure `presentation.revealAllEnemyStats`).

  Tutte le carte hanno la stessa altezza. Fino a 10 nemici stanno in una colonna; oltre, `enemyGrid` aggiunge colonne bilanciate che crescono verso il centro (è un pop-up, quindi coprire la scena per un momento è accettabile). La finestra entra ed esce da sinistra (32px e dissolvenza in 300ms) e resta visibile durante le azioni. La visibilità la decide `useEnemyPanelVisibility`:
  - `manual`: la finestra segue il flag `visible` impostato dal GM;
  - `auto`: compare quando cambia qualcosa che i giocatori possono vedere sui nemici e sparisce dopo `autoHideSeconds`. Ogni nuova modifica fa ripartire il conto alla rovescia, e il GM può comunque forzarla con `visible`.

- **Sfondo:** un'immagine o un video in loop (muto); se non è impostato, o il file non c'è più, si usa un fondale al tramonto con una griglia prospettica.
- **Asset:** `useAsset(id)` / `useAssetUrl(id)` leggono da `AssetSourceContext` (vedi la fase 7).
- **`useDisplayStore`:** contiene la battaglia mostrata, che non è lo stato autorevole; la alimenta la sincronizzazione.
- **Anteprima:** `#/display?demo=1` carica un incontro di esempio che copre tutti gli stati visivi.
- **Font** (`index.css`, importati in `main.tsx`, inclusi nel pacchetto e quindi disponibili offline): `font-display` è Cinzel (nomi ed eventi), `font-heading` Antonio (titoli dell'interfaccia), `font-sans` PT Sans Narrow sotto il nome "Leaf Interface" (`src/fonts/interface.css`, ingrandito del 9%), `font-sidebar` Inter (solo il menu laterale), `font-symbols` i simboli di Fabula Ultima.
- **Simboli di gioco** (`src/features/display/symbols`): `SYMBOLS` associa ogni elemento, tipo di abilità, PV, PM e Cura a uno o più segni e a un colore; `GameTerm` disegna simbolo e nome, `GameSymbol` il solo simbolo. Un segno è una lettera del font Fabula Ultima Icons, che fa parte del kit ufficiale della licenza ed è utilizzabile in ogni progetto (Style Guide, p. 11), oppure un'icona Lucide dove il font non ne ha. La lettera è generata dal CSS, quindi non entra nel testo della pagina. Le minuscole sono i disegni pieni, le maiuscole quelli con contorno e colori propri. Gli status restano in `hud/statusVisuals.ts`.

## Plancia del Master (fase 3)

**Battaglia** (ex Controllo schermo, rotta `#/master/battle`) è una plancia master/detail (`master/screen`, `master/field`, `master/detail`). Da 1280 px la pagina occupa l'altezza della finestra e i due riquadri scorrono ciascuno per conto suo; sotto, si impilano.

- **Barra della pagina:** nome della scena, "Mostra/Nascondi finestra nemici" (un comando dal vivo, sempre a portata) e ⚙ **Impostazioni schermo**, un popover con modalità della finestra nemici (Manuale/Automatica), secondi di auto-nascondi (registrati all'uscita dal campo; fuori da 1–120 vengono rifiutati) e "Mostra PV/PM di tutti i nemici".
- **Campo (a sinistra):** party e nemici come card compatte, lette come quelle del Display: nome in Cinzel, Crisi/KO, status, barre PV/PM in linea, ritratto o sprite (o il segnaposto) come sfondo semitrasparente. Sulle card **non ci sono azioni**: il clic seleziona il combattente. Il menu "⋯" contiene solo Sposta su/giù, "Mostra/Nascondi PV/PM ai giocatori" (nemici) e "Rimuovi dalla battaglia…", con conferma.
- **Schiera:** dal pulsante "Schiera" in testa al campo si apre un popover con le schede Scena, Party, Nemici (×N) e Al volo. A campo vuoto le stesse schede stanno direttamente sotto la lista e ci restano durante l'allestimento, finché il GM preme "Fatto" o inizia la battaglia.
- **Dettaglio (a destra):**
  - nessuno selezionato: **Azione del GM**, senza attore (trappole, pozioni, correzioni);
  - combattente selezionato: intestazione con PV/PM, status e note del GM della scheda; elenco delle abilità salvate (tipo, effetto, promemoria), poi le azioni libere usate in questa battaglia ("Solo in questa battaglia"), più "Azione libera";
  - scelta un'abilità, il **compositore**: nome, effetto (anche "Nessun effetto"), costo PM se l'attore ha PM, e la lista dei bersagli. Ogni bersaglio spuntato ha il suo esito: tipo (Danno PV, Cura PV, Danno PM, Recupero PM), valore facoltativo e status da aggiungere o togliere (un clic su un'icona aggiunge lo status, o lo toglie se il bersaglio lo ha già). "Agisci" esegue `PERFORM_ACTION`; Invio in un campo fa lo stesso; Esc torna indietro di un livello.
- **Anteprima flottante** (`master/preview`): lo schermo dei giocatori in una finestra sopra la plancia, in tutte le sezioni. Si trascina dalla barra del titolo (o con le frecce), si ridimensiona dall'angolo in 16:9, si riduce alla sola barra. Aperta/chiusa, posizione e dimensione restano nel browser (`leaf-screen.preview-window`); il pulsante "Anteprima" della barra in alto la mostra o la nasconde.
- **Battaglia:** "Termina battaglia" apre la scelta dell'esito (fase 8); passato il suo tempo il banner se ne va e si torna alla scena (fase 37).
- **Libreria in battaglia:** le schede Party e Nemici restano modificabili anche a battaglia in corso. Ogni salvataggio manda `SYNC_UNIT`, così chi è in campo da quella scheda si aggiorna subito. Per un personaggio in campo i PV/PM attuali sono in sola lettura nella scheda (si cambiano dalla plancia e tornano sulla scheda quando esce); una scheda in campo non si può eliminare.
- **Errori di dominio:** compaiono in un banner localizzato in base al codice, che si può chiudere.
- **Componenti UI condivisi** (`src/shared/ui`): `Button`, `TextField`, `NumberField`, `Toggle` (`role="switch"`), `Panel`, `Menu`, `Popover` e `ConfirmDialog` (la domanda prima di un comando che non si può annullare).
- **Code splitting:** Master e Display sono caricati separatamente (`lazy` di React Router), e il service worker li mette entrambi in cache per l'uso offline.

## Animazioni base (fase 5)

Libreria: **Motion** (`motion/react`). `MotionConfig reducedMotion="user"` rispetta l'impostazione "riduci movimento" del sistema operativo, e anche le transizioni CSS hanno `motion-reduce`.

- **Effetti visivi** (`src/features/display/fx`):
  - `eventsToFx` è una funzione pura che trasforma gli eventi di dominio ricevuti con lo `STATE` in effetti: `damage`, `heal`, `mpLoss`, `mpGain`, `crisis`, `ko`, `revive`. Un danno 0 resta visibile ("0"); le variazioni di PM nulle no.
  - `useFxStore` è la coda degli effetti in corso, limitata a 40 per non accumulare effetti scaduti se la scheda resta in background. Ogni effetto si toglie da solo a fine animazione.
  - Gli effetti arrivano alla scena tramite `FxContext`: il Display lo fornisce, l'anteprima della plancia no, quindi lì non ci sono testi fluttuanti.
- **Testo fluttuante:** sopra lo sprite compaiono i danni (bianco), le cure (verde, `+8`), i PM (azzurro, `−8 PM`), la Crisi ("Crisi!"), il KO e gli status applicati ("Avvelenato!", in una tinta chiara del colore del badge). I testi restano fermi e appaiono/scompaiono in dissolvenza. Ogni bersaglio ha due corsie che procedono in parallelo: i numeri dei PV (danni e cure), appena sotto, e tutti gli altri testi (Crisi, KO, PM, status). Così "12" compare insieme a "Crisi!". Dentro ogni corsia i testi vengono mostrati uno alla volta, sempre nello stesso punto e nell'ordine in cui sono avvenuti: il successivo parte quando il precedente è sparito. Bersagli diversi procedono in parallelo.
- **Reazione dello sprite:**
  - un danno lo fa tremare e lampeggiare;
  - una cura o una rianimazione gli dà un bagliore verde;
  - il passaggio a KO (desaturazione) avviene con una transizione.
- **Barre con scia:**
  - sul danno la barra scende subito e una scia rosa si svuota dopo 350 ms;
  - sulla cura una scia verde chiara cresce subito e la barra la segue dopo 300 ms.

  Anche i numeri di PV e PM scorrono verso il nuovo valore (`AnimatedNumber`, che aggiorna il DOM senza far ri-renderizzare React).

- **Entrate e uscite:** i nemici entrano da sinistra e il party da destra, scaglionati di 0,12 s. Chi viene rimosso svanisce. Quando la formazione cambia (riordino, aggiunte), gli sprite e le targhette scivolano nelle nuove posizioni.
- **Dissolvenze di inizio e fine battaglia:** `PlayerScreen` passa da attesa a battaglia e viceversa con una dissolvenza al nero di 0,6 s per lato (`AnimatePresence mode="wait"`). A fine scena (`END_SCENE`) la battaglia svanisce mostrando ancora l'ultimo fotogramma, nemici e banner dell'esito compresi, prima della schermata di attesa.
- **Test:** `MotionGlobalConfig.skipAnimations = true`, così i test verificano gli stati finali e non i singoli fotogrammi.

## Rotte

Si usa l'hash routing, che funziona offline e su qualsiasi host statico:

- `#/master` è la plancia del GM e apre la **Regia** (`#/master/stage`). Le altre sezioni: `battle`, `maps`, `party`, `enemies`, `audio`, `video`, `settings`; l'editor di una scena è `scenes/:sceneId` (`?new=1` mette il cursore sul nome). I vecchi indirizzi `screen` e `scenes` portano a `battle` e a `stage`;
- `#/display` è lo schermo dei giocatori, aperto dal Master con `window.open` (vedi [Schermo giocatori nel browser](#schermo-giocatori-nel-browser)). Aperto dalla plancia l'audio parte da solo; aperto a mano lo sblocca il primo clic. `?demo=1` mostra una battaglia di prova, `?demo=scene` le transizioni tra scene.

## Sincronizzazione Master → Display (fase 4)

- **Trasporto:** `SyncTransport` (`src/app/sync/transport.ts`). L'implementazione reale è su `BroadcastChannel('leaf-screen.sync')` (`src/infra/sync`); ce n'è una in memoria per i test. Si può sostituire, per esempio con un WebSocket per un Display su un altro PC, senza toccare la logica.
- **Protocollo** (`protocol.ts`, v2 dalla fase 11): ogni messaggio in arrivo è validato con Zod e quelli non validi vengono ignorati, compresi quelli di un'altra versione.

```ts
type SyncMessage =
  | { v: 2; type: 'HELLO'; displayId } // Display → Master: "mandami lo stato"
  | { v: 2; type: 'HEARTBEAT'; displayId } // Display → Master: ogni 4 s
  | { v: 2; type: 'BYE'; displayId } // Display → Master: finestra in chiusura
  | { v: 2; type: 'STATE'; session; seq; battle; show; events } // Master → Display
```

- **`STATE`:** è sempre uno **snapshot completo** di ciò che i giocatori possono vedere, più gli eventi che l'hanno prodotto (serviranno alla coreografia nelle fasi 5–6). `session` cambia quando il Master viene ricaricato, `seq` cresce all'interno della sessione: il Display scarta i messaggi vecchi o duplicati e ricomincia a contare quando cambia la sessione.
- **Proiezione** (`projectForPlayers` e `projectEventsForPlayers` nel dominio): in preparazione al Display **non arriva nessun combattente** e nessun evento sui combattenti; i nemici in preparazione restano segreti invece di essere solo nascosti a video. Il Display mostra la `WaitingScreen` (sfondo `presentation.waitingBackgroundAssetId`, o quello predefinito se è null). `PlayerScreen` sceglie tra schermata di attesa e scena di battaglia ed è usato sia dal Display sia dall'anteprima della plancia. Senza plancia collegata il Display mostra la stessa schermata di attesa, con una piccola nota per il GM.
- **Ordine di apertura:**
  - Display aperto dopo il Master: manda `HELLO` e riceve subito lo stato.
  - Master aperto o ricaricato dopo il Display: pubblica lo stato all'avvio, e il Display lo accetta come nuova sessione.
- **Presenza:** il Master conta gli schermi collegati, aggiungendoli con `HELLO`/`HEARTBEAT` e togliendoli con `BYE` o dopo 12 s di silenzio. L'header mostra "Schermo giocatori collegato" oppure "non collegato".
- **Hook React:** `useMasterSync` nella plancia e `useDisplaySync` nel Display, quest'ultimo disattivato con `?demo=1`.

## Sequenza d'azione (fase 6)

**Dominio.** `PERFORM_ACTION` riceve un'`Action` (`src/domain/action.ts`), validata con Zod:

- `actorId`, oppure `null` quando agisce il GM (allora `mpCost` è 0);
- `name`, che diventa il banner sullo schermo dei giocatori (vuoto = niente banner);
- `effect`, uno degli effetti integrati (`slash`, `impact`, `fire`, `ice`, `thunder`, `light`, `shadow`) oppure `null`: nessun effetto grafico, solo l'impatto;
- `mpCost`, pagato dall'attaccante;
- `targets`: uno o più bersagli, ognuno con il **proprio esito**: `change` (`damage`, `heal`, `mpDamage` o `mpRestore`, con l'importo; `null` = nessuna variazione), `addStatuses` e `removeStatuses`. Ogni bersaglio deve avere almeno un effetto.

L'azione è applicata come catena di comandi base, tutto o niente, con PM sufficienti (`NOT_ENOUGH_MP`). Si può eseguire anche in preparazione: lo stato cambia, ma la proiezione non manda la sequenza ai giocatori. Gli eventi si aprono con `ACTION_PERFORMED` (attaccante o null, nome, effetto o null, bersagli), seguito dagli esiti: PM spesi, danni o cure, soglie, status aggiunti o tolti.

Le abilità salvate (`Ability` sulla scheda) hanno un tipo facoltativo (`type`: mischia, distanza, incantesimo, incantesimo offensivo, altra azione), che serve solo al GM e non arriva al Display, e `effect` e `kind` facoltativi: `kind: null` è un'abilità di soli status.

**Azioni libere ricordate.** Quando un combattente esegue un'azione libera con un nome, il compositore la trasforma in un'`Ability` (`abilityFromAction`: nome, effetto e suono come usati; tipo e status aggiunti come predefiniti; costo PM e valore come promemoria; gli status tolti restano fuori) e la salva con `REMEMBER_ABILITY` in `battle.battleAbilities`. La chiave è la scheda (`abilityOwnerKey`: `unit:<id>`, o `combatant:<id>` per chi è stato aggiunto al volo), quindi le copie dello stesso nemico le condividono. Un nome già presente, maiuscole a parte, aggiorna l'abilità invece di duplicarla; una con lo stesso nome di un'abilità della scheda non viene mostrata. `FORGET_ABILITY` ne toglie una. La libreria non cambia mai: `LOAD_ENCOUNTER` e `END_ENCOUNTER` svuotano l'elenco, e `projectForPlayers` non lo manda al Display.

**Display: il regista** (`choreography/sequencer.ts`, indipendente da React). Ogni aggiornamento del Master passa da una coda:

- gli aggiornamenti normali vengono applicati subito;
- quelli che si aprono con `ACTION_PERFORMED` vengono recitati come sequenza: `advance` (280 ms) → `cast` (240 ms) → `effect` → `retreat` (280 ms);
- senza effetto grafico l'attore avanza e carica lo stesso, poi l'impatto arriva dopo un colpo breve (`NO_EFFECT_TIMING`, 300 ms);
- senza attore (azione del GM) nessuno si muove: solo banner ed eventuale effetto sui bersagli, poi l'impatto. Se mancano anche nome ed effetto l'aggiornamento viene applicato subito;
- il nuovo stato viene applicato **solo all'impatto**, cioè al punto dell'effetto indicato da `impactAt`. È in quel momento che barre, targhette, numeri, scossa e Crisi si aggiornano;
- l'ordine di arrivo è sempre rispettato;
- con 3 o più aggiornamenti in attesa, le sequenze vengono saltate per tornare in pari;
- con "riduci movimento" le azioni vengono applicate subito;
- alla chiusura la sequenza si interrompe e viene mostrato l'ultimo stato.

Il passo corrente si trova in `useChoreoStore`.

**Display: la messa in scena.**

- L'attaccante avanza di 90 px verso il centro e ha un bagliore di carica.
- `EffectLayer` disegna l'effetto su ogni bersaglio, in SVG animato con Motion, con un proprio `AnimatePresence`: quello del cambio schermata con `initial={false}` altrimenti farebbe partire gli effetti dall'ultimo fotogramma.
- `ActionBanner` mostra il nome in alto al centro. L'HUD sta nelle colonne laterali, quindi la finestra nemici resta al suo posto e i giocatori vedono le barre scendere all'impatto.
- Un effetto personalizzato (fase 7) mostra il suo video al posto del disegno integrato.

**Master: il compositore** (`master/action`, `master/detail`).

- La selezione e la bozza vivono in `useActionDraft`, fuori dallo stato della battaglia: niente sincronizzazione, niente salvataggio. `buildAction` (puro) trasforma la bozza in un'`Action` o dice cosa manca (bersagli, valori non validi, PM insufficienti).
- Un'abilità precompila nome, effetto, tipo e status su tutti i bersagli; costo PM e valore restano promemoria, il numero vero lo scrive il GM.
- Dopo "Agisci" si torna alle abilità dello stesso attore, o a un'azione del GM vuota.

## Libreria asset e audio (fase 7)

**Dove stanno i file.** Tutto è nel database `leaf-screen-library` (Dexie, versione 3: la v3 sposta lo specchia dalle schede al layout delle scene), accanto a schede e scene:

- `assets`: i metadati di ogni file (`AssetMeta`: nome, tipo, scaffale, MIME, dimensione, pixel, durata);
- `assetBlobs`: i byte, come `ArrayBuffer` + MIME, separati dai metadati così gli elenchi non li caricano (e l'`ArrayBuffer` si clona in modo affidabile in ogni browser e nei test);
- `effects`: gli effetti composti nello Studio (`StudioEffect`);
- `settings`: i suoni di sistema e degli effetti (`SoundSettings`, chiave `sounds`).

Il Display legge lo stesso database (stessa origine): i file **non passano mai** dal canale di sincronizzazione, che porta solo gli id. Al primo caricamento si chiede al browser l'archiviazione persistente (`navigator.storage.persist()`), così non svuota la libreria quando ha poco spazio.

**Scaffali.** Ogni file ha un ruolo che decide dove viene offerto: `art` (sprite e ritratti, immagini), `background` (immagini o video), `effect` (video), `music`, `sfx` (audio). `addAsset` ricava il tipo dal MIME e rifiuta i file che non c'entrano (`AssetRejectedError`: `unsupported` o `wrongShelf`). Un file caricato da una scheda o da una scena va nello scaffale comune ed è riutilizzabile ovunque.

**Eliminare un file** toglie ogni riferimento: sprite/ritratti e suoni delle abilità nelle schede, sfondo/musica delle scene, suoni degli effetti e di sistema. Gli effetti perdono le clip che lo usavano (fase 25). Prima di confermare la plancia dice in quanti punti il file è usato. Gli editor aperti seguono queste modifiche esterne, così un salvataggio automatico non rimette un id cancellato.

**Dagli id agli URL** (`app/assets/assetResolver.ts`). Un `AssetSource` è un piccolo store esterno (`peek`, `load`, `subscribe`) letto da `useAsset(id)` con `useSyncExternalStore`. `createBlobAssetSource` carica il Blob una volta sola e tiene un object URL per file per tutta la vita della finestra (i file non cambiano mai). L'app lo fornisce in `App`; i test usano `AssetResolverProvider` con un resolver sincrono. Senza fonte non si risolve nulla e si vedono i segnaposto.

**Effetti.** `EffectRef` è un effetto integrato (`EffectId`) o `custom:<id>`; lo usano `Action`, `Ability` e l'evento `ACTION_PERFORMED`. Vedi le fasi 25 e 26.

**Suoni.** `soundCues(events, settings, customEffects)` è puro e decide cosa suona quando un aggiornamento "atterra" (all'impatto per le azioni, subito per il resto; il sequencer lo segnala con `onLand`):

1. il suono dell'azione (preso dall'abilità), altrimenti quello dell'effetto (integrato: dalle impostazioni; personalizzato: il suo);
2. altrimenti il suono di sistema: colpo per danni PV o PM (non il costo in PM dell'attore), cura per PV o PM recuperati;
3. in più il suono del KO, e quello di inizio battaglia su `BATTLE_STARTED`.

**Musica e volumi** sono nello stato autorevole (`presentation.audio`: brano, volume musica e effetti 0–100, muto), quindi viaggiano con la sincronizzazione e restano salvati (persistenza v6). `LOAD_SCENE` porta la musica della scena; `END_SCENE` la toglie e lascia i volumi. Il Display suona il brano solo a battaglia in corso; a battaglia terminata, la musica dell'esito (fase 8).

**Motore audio** (`infra/audio/audioEngine.ts`, Web Audio): un gain per la musica, uno per gli effetti, uno principale per il muto. La musica arriva in streaming da un `<audio>` in loop; ogni cambio di brano è una dissolvenza incrociata di 1,5 s. Gli effetti sonori vengono decodificati una volta e risuonati dalla memoria. Il clic "Premi per iniziare" sblocca l'audio (politica di autoplay); prima di allora gli effetti sonori vengono ignorati, così non si accumulano.

**Plancia.**

- `AssetPicker` (carica, scegli dalla libreria, togli; trascina un file sopra per caricarlo; ▶ per ascoltare l'audio sulle casse del GM) sostituisce i segnaposto: sprite e ritratto nelle schede, suono delle abilità, sfondo e musica delle scene, sfondo dell'attesa in ⚙ Impostazioni schermo.
- **Video:** scaffali Sfondi, Effetti delle abilità, Effetti d'ambiente, Immagini delle schede.
- **Audio:** scaffali Musiche ed Effetti sonori; suoni di sistema; suoni degli effetti integrati.
- **Barra di Controllo schermo:** popover Audio (brano dal vivo e i due volumi) e il pulsante Silenzia.
- `EffectSelect` elenca gli effetti personalizzati dopo quelli integrati; `useEffectName` dà il nome di qualsiasi effetto.

## Layout della scena

**Dati.** `BattleScene.layout` è una mappa `LayoutKey → SceneSprite` (`transform` o `null`, `depth` o `null`, `flip`). La chiave è stabile: `party:<unitId>` oppure `enemy:<unitId>:<n>`, con `n` = numero della copia nel totale per scheda (la stessa numerazione dei nomi). Si salvano solo gli sprite toccati; `pruneLayout` (al salvataggio e quando si elimina una scheda) toglie le copie che non ci sono più e le voci uguali al default. `resetLayout` riporta tutti (o una selezione) in formazione automatica e tiene lo specchia. `sceneCombatants` copia il layout su `placement`, `depth` e `flipSprite` dei combattenti.

**Vincoli** (`domain/placement.ts`): i piedi restano nella metà del proprio lato (nemici a sinistra, party a destra, a 40 px dal bordo), scala 25–300%, rotazione −180…180°, livelli di profondità −5…+5.

**Rendering.** `resolveSlots` dà a ogni sprite `x`, `y`, `scale`, `rotation` e `zIndex = y + depth × 2000`, quindi un livello più alto vince sempre e a parità decide la posizione. La formazione è un contesto di stacking isolato, così questi z-index non superano targhette, effetti e HUD. La rotazione gira il corpo attorno ai piedi; l'ombra a terra resta piatta. Testi fluttuanti, effetti e targhette usano già `x`, `y` e `scale` dello slot.

**Anteprima live** (`features/master/scenes/layout/`). Dalla sezione "Disposizione in campo" della scena si apre un editor a tutto schermo che mostra la vera `BattleScene` (battaglia di anteprima con `phase: 'active'` e id = chiavi di layout) dentro `FitStage`. `SceneEditingContext` spegne gli ingressi e le transizioni di posizione. `HandlesLayer` disegna sopra lo stage, in pixel di schermo: riquadri cliccabili per ogni sprite (il più in alto vince), maniglie di scala e rotazione, guide d'aggancio (`snapping.ts`: piedi degli altri sprite, centro del campo, griglia da 40 px; Alt le sospende) e la mini-barra Specchia / Avanti / Indietro / Ripristina. Ci sono anche l'elenco degli sprite, l'ispettore con valori esatti (anche su più sprite) e le scorciatoie da tastiera. Durante un trascinamento il layout vive nell'editor e passa alla scena al rilascio; da lì lo salva l'autosalvataggio dell'editor della scena.

## Fine della battaglia (fase 8)

**Ciclo di vita.** Le fasi sono tre: `preparation` → `active` → `ended`.

- `END_BATTLE { outcome }` (solo da `active`) mette `BattleState.outcome` e passa a `ended`: **il campo resta com'è**, nemici KO e targhette compresi, e lo schermo dei giocatori mostra il banner. Si possono ancora correggere valori.
- `RESUME_BATTLE` toglie il banner e torna ad `active`, per un esito scelto per errore (non c'è annulla).
- `END_SCENE` (da qualsiasi fase) fa quello che faceva il vecchio `END_BATTLE`: tutti escono dal campo, PV e PM del party tornano sulle schede, si torna in `preparation` e alla schermata di attesa.
- `START_BATTLE` vale solo in preparazione. Lo schema rifiuta un esito fuori da `ended`, e `ended` senza esito. Persistenza v8.

**Esito** (`domain/outcome.ts`): `kind` è `victory`, `defeat`, `flee` o `custom`; `text` (al massimo 40 caratteri) è il testo del banner. Vuoto vuol dire quello predefinito del tipo ("Vittoria!", "Sconfitta…", "Fuga!"), tradotto dal Display; un esito personalizzato lo richiede.

**Scorciatoie.** `suggestedOutcome(state)` (puro) propone la vittoria quando tutti i nemici sono KO e la sconfitta quando lo è tutto il party (un lato vuoto non conta). La plancia mostra allora "Vittoria"/"Sconfitta" accanto a "Termina battaglia": un clic e il banner compare col testo predefinito. Il modulo di "Termina battaglia" preseleziona lo stesso esito; il GM può comunque sceglierne un altro e il testo. Lì c'è anche "termina la scena senza banner".

**Display** (`effects/OutcomeBanner.tsx`, sopra tutto lo stage):

- **vittoria**: la finestra JRPG si apre a molla, il testo grande in Cinzel con un solo riflesso di luce (niente bagliore a riposo; con "riduci movimento" solo dissolvenza);
- **sconfitta**: la scena perde colore e si scurisce, il testo scende lentamente, senza finestra;
- **fuga e personalizzato**: solo testo, su una fascia scura sfumata.

I testi lunghi vanno a capo su due righe bilanciate. Con "Termina scena" il banner sfuma insieme alla battaglia nella schermata di attesa.

**Musica.** In Audio → Fine della battaglia si sceglie un brano per la vittoria e uno per la sconfitta (`SoundSettings.outcomes`), da suonare in loop o una volta sola. `musicFor(battle, settings)` (puro) decide cosa suona: la musica della battaglia in `active`, quella dell'esito in `ended`, silenzio per fuga e personalizzato e in preparazione. Il cambio è la solita dissolvenza incrociata. `RESUME_BATTLE` riporta la musica della battaglia, perché il brano resta in `presentation.audio` finché la scena non termina.

## Nome e salvataggi (fase 9)

_Superata dalla fase 29: nome cambiato di nuovo e migrazione dai vecchi nomi rimossa. Resta la regola di un solo posto per i nomi._

Il progetto diventa **Fable Screen**: non più solo uno schermo di battaglia, ma lo schermo di gioco del GM (scene fuori dal combattimento, musica, testi, battaglie).

- **Un solo posto per i nomi.** Tutti i nomi che l'app salva o condivide tra le finestre stanno in `src/shared/lib/storageKeys.ts`, con il prefisso `fable-screen`: le chiavi di `localStorage` (`fable-screen.battle`, `.lang`, `.preview-window`), il database `fable-screen-library`, il canale `fable-screen.sync` e il nome della finestra Display.
- **Migrazione dei vecchi dati** (`src/infra/storage/legacyMigration.ts`), a ogni avvio e senza effetto quando non c'è più niente da spostare:
  - `localStorage`: ogni chiave `fu-battle.*` passa al nuovo nome, a meno che il nuovo non contenga già qualcosa (vince il dato più recente), poi viene tolta. Gira in modo sincrono in `src/migrateLegacyStorage.ts`, il primo import di `main.tsx`, perché gli store leggono `localStorage` appena caricati.
  - IndexedDB: se esiste `fu-battle-library`, lo si apre con `LibraryDb` (così un database vecchio passa per i soliti upgrade), si copiano le righe a blocchi con `bulkPut` (i file pochi alla volta, perché possono essere video pesanti) e poi lo si cancella. `main.tsx` aspetta la copia prima di montare l'app; un Web Lock evita che Master e Display la facciano insieme. Se la copia si interrompe, il vecchio database resta e all'avvio successivo la copia riparte: `bulkPut` la completa senza duplicati.
  - Canale e nome della finestra non sono mai salvati: cambiano e basta.

## App desktop (fase 10)

La stessa web app, impacchettata con Electron per Windows (installer NSIS e portable) e Linux (AppImage). La PWA resta: il codice delle pagine è identico, l'app desktop aggiunge solo ciò che il browser non può fare.

- **Struttura.** `electron/` contiene il processo principale (`main.ts`, ESM), il preload (`preload.cts`, CommonJS perché gira in sandbox e può richiedere solo `electron`) e moduli puri testati con Vitest: `appProtocol.ts` (file serviti e CSP), `displayPlacement.ts` (scelta del monitor), `desktopSettings.ts` (preferenze in `userData`). Si compilano con `tsc` (`electron/tsconfig.build.json` → `dist-electron/`); `electron/tsconfig.json` è nel `tsc -b` della CI.
- **Origine stabile.** Le pagine non si aprono da `file://` ma dal protocollo privilegiato `app://leaf-screen/` (standard e sicuro), che serve `dist/` con una Content-Security-Policy restrittiva (`blob:` ammesso per i file della libreria). Master e schermo giocatori hanno così la stessa origine: IndexedDB, `localStorage` e BroadcastChannel funzionano come nel browser, senza cambiare nulla nella sincronizzazione.
- **Build.** `vite build --mode electron` disattiva vite-plugin-pwa (niente service worker né manifest; `virtual:pwa-register` resta risolto e non fa nulla). Le librerie delle pagine sono `devDependencies`, perché Vite le mette già nel bundle; in `dependencies` resta solo ciò che serve al processo principale (`electron-updater`), così `electron-builder` non copia `node_modules` inutili nell'app.
- **Ponte** (`electron/bridge.ts`, solo tipi). Il preload espone `window.leafScreen`: versione, monitor, monitor preferito, apri/chiudi schermo giocatori, stato degli aggiornamenti. Il processo principale accetta IPC solo dalle pagine dell'app. Nel renderer `src/app/platform/desktop.ts` lo legge (`null` nel browser) e `displayWindow.ts` (`openPlayerScreen`) decide: IPC nel desktop, `window.open` nel browser.
- **Schermo giocatori.** Senza bordi e a schermo intero sul monitor scelto (`chooseDisplay`: quello preferito se collegato, altrimenti il primo non principale); con un solo monitor si apre come finestra 1280×720. F11 alterna lo schermo intero, Esc lo lascia. Se un monitor viene scollegato la finestra torna visibile. La finestra ammette l'autoplay, quindi il Display salta "Premi per iniziare" e sblocca l'audio da solo. Il monitor si sceglie dalla barra dei comandi (`DesktopControls`, solo con più monitor) e resta in `desktop-settings.json`.
- **Sicurezza.** `contextIsolation`, `sandbox`, niente `nodeIntegration`; nessuna nuova finestra né navigazione fuori dall'app; permessi negati tranne lo schermo intero; un'istanza sola (due Master si contenderebbero lo stesso schermo e la stessa libreria); menu nascosto fuori dallo sviluppo.
- **Aggiornamenti.** `electron-updater` controlla le GitHub Release all'avvio e ogni 6 ore, solo nell'app installata e nell'AppImage (non nella portable né in sviluppo). Scarica in sottofondo; la barra dei comandi mostra il download e poi **Riavvia e aggiorna**: l'app non si riavvia mai da sola durante una sessione. Il workflow `release.yml` parte a ogni push su `main`: se la versione di `package.json` non ha ancora un tag prepara una release in bozza, esegue i test, costruisce Windows e Linux e solo alla fine la pubblica, creando il tag. Una release incompleta non esiste mai. La CI rifiuta le PR verso `main` che non aumentano la versione.
- **Dati separati.** Browser e app desktop hanno origini diverse, quindi librerie diverse: i dati si spostano con un backup `.leaf` (fase 16).

## Schermo giocatori nel browser

Solo Chromium (Chrome, Edge). Altrove, con un solo monitor o senza permesso, resta la finestra 1280×720 da spostare a mano.

- **Monitor** (`app/platform/browserMonitors.ts`, Window Management API). Con più monitor "Apri schermo giocatori" chiede una volta il permesso e apre la finestra grande quanto il monitor scelto nelle Impostazioni, altrimenti il primo su cui non c'è la plancia. Il browser non dà ai monitor un identificativo stabile: la scelta (`leaf-screen.player-monitor`) ricorda nome, risoluzione e posizione, e se non corrisponde più torna automatica.
- **Schermo intero** (`app/platform/playerFullscreen.ts`). Una pagina ci va solo dopo un clic fatto su di lei, e aprire un popup già a schermo intero non è possibile per un sito normale. Il pulsante "Schermo intero" della plancia cede quindi il proprio clic alla finestra dei giocatori (`postMessage` con `delegate: 'fullscreen'`). Serve la finestra vera, non il BroadcastChannel: ogni 2 s il Display si annuncia a `window.opener` e dice se è già a schermo intero, così il pulsante torna anche dopo un ricaricamento della plancia.

## Aree, scene e messa in onda (fase 11)

Il modello dati della Regia. In questa fase non cambia niente di visibile: le pagine arrivano nelle fasi 12–15.

- **Area** (`domain/area.ts`): un luogo della campagna che raccoglie le sue scene. Ha nome, copertina facoltativa (solo per il Master, non arriva mai ai giocatori) e posizione `order`.
- **Scena** (`domain/scene.ts`): un'unione discriminata su `kind`, con in comune `id`, `areaId`, `order`, `name`, `updatedAt`.
  - `battle`: la vecchia `BattleScene` (party, nemici, sfondo, musica, layout), invariata.
  - `narrative`: `media` (immagine, GIF o video in loop, con `videoAudio` spento di default), `texts` (`TextOverlay`, in `domain/text.ts`), `audio` (traccia e fade in, fade out, dissolvenza incrociata) e `transitionSeconds`. Ogni durata è `null` per usare il default, `0` per non sfumare.
- **Default** (`domain/showDefaults.ts`): transizione 1 s, fade in e fade out 2 s, dissolvenza incrociata 2 s. Si salvano nelle impostazioni della libreria (chiave `show`).
- **Testi** (`TextOverlay`): stile (font, grandezza, colore `#rrggbb`, allineamento, contorno, ombra), posizione sullo stage 1920×1080 con un punto di ancoraggio, `autoShow` e `autoHideSeconds`. Il font è `builtin:<nome>` oppure `asset:<id>`.
- **Font nella libreria**: nuovo tipo e scaffale `font` (la pagina arriva nella fase 15). I file si riconoscono dall'estensione (.ttf, .otf, .woff, .woff2), perché i browser spesso danno un tipo vuoto, e si salvano con il tipo giusto (`font/ttf`…).
- **In onda** (`domain/show.ts`): `ShowState` è lo stato autorevole del Master, in `showStore` (persistito in `leaf-screen.show`, così una ricarica del Master non cambia lo schermo; una nuova apertura parte dal nero).
  - `mode`: `scene` o `battle`. Durante la battaglia la scena narrativa resta in `live`, e `EXIT_BATTLE` ci torna.
  - `live`: lo snapshot della scena (`LiveScene`), con le durate già risolte sui default (`resolveLiveScene`): il Display non legge né la libreria delle scene né le impostazioni.
  - `cue`: cresce a ogni cambio di immagine (`GO_LIVE`, `ENTER_BATTLE`, `EXIT_BATTLE`) ed è la chiave della dissolvenza incrociata.
  - `textVisibility`, `quickText` (il testo improvvisato) e `blackout` (con o senza audio).
  - `applyShowCommand` è puro e restituisce lo stesso oggetto quando un comando non cambia niente, così al Display non parte nessun messaggio inutile.
- **Messa in onda** (`app/show/liveScene.ts`): `goLive(sceneId)` legge scena e default, risolve lo snapshot e lo manda in onda. `useLiveSceneRefresh`, nella shell del Master, osserva la scena in onda e i default: se il GM li modifica, `REFRESH_LIVE` aggiorna lo schermo senza una nuova transizione. I testi già visibili restano tali, quelli nuovi aspettano il GM. Una scena cancellata resta a video com'era.
- **Libreria.** Dexie **v4**:
  - tabella `areas` e indici `[areaId+order]` sulle scene;
  - l'upgrade sposta le scene esistenti, tutte battaglie, nell'area "Battaglie", in ordine di nome.

  API:
  - `listAreas`, `createArea`, `saveArea`, `deleteArea` (con le sue scene), `reorderAreas`, `ensureArea`;
  - `listScenes(areaId?)`, `listBattleScenes`, `getScene`, `addScene` (in fondo all'area);
  - `moveScene(id, areaId, index)`, che riordina e sposta tra aree, rinumerando entrambe da 0.

  `assetUsage` e `deleteAsset` considerano anche copertine, immagini, musica e font delle scene: un testo con un font cancellato passa al font predefinito.

- **Sincronizzazione v2**: `STATE` porta `battle` (proiettata come prima) e `show`. Il Master pubblica a ogni cambio di uno dei due. Il Display applica subito lo `show`, mentre la battaglia passa dal sequencer come prima.

## Schermo del programma (fase 12)

Il Display mostra quello che è in onda: la scena narrativa o la battaglia. Lo decide il Master con `show`.

- **`ProgramScreen`** (`display/program/`) sostituisce `PlayerScreen` nel Display e nell'anteprima del Master. `programOf(show)` sceglie lo strato:
  - `mode: 'scene'` con una scena in `live` → `NarrativeScene`, con chiave `scene:<cue>`;
  - altrimenti → lo schermo di battaglia di sempre (attesa in preparazione, poi la battaglia), con chiave `battle`. Finché nessuna scena è mai andata in onda, chi usa solo le battaglie vede lo schermo come prima.
- **Dissolvenza incrociata**: `AnimatePresence` **senza** `mode="wait"`, una chiave per `cue`. Lo strato nuovo sta sopra (z-index = `cue`) e sfuma da 0 a 1 in `live.transitionSeconds`; quello vecchio resta pieno sotto e se ne va quando l'altro è coperto. Sfumare solo lo strato entrante evita il calo di luminosità a metà. La stessa durata vale per l'entrata e l'uscita della battaglia; con `0` il taglio è netto.
- **Attesa del file**: lo strato nuovo aspetta che l'immagine sia caricata (`onLoad`) o che il video abbia il primo fotogramma (`onLoadedData`), al massimo `READY_TIMEOUT_MS` (1,5 s). Una scena senza immagine, o con il file cancellato, è nera e parte subito. `useAssetLoad` distingue "in caricamento" (`undefined`) da "assente" (`null`).
- **Schermo nero**: uno strato sopra tutto, con dissolvenza di `BLACKOUT_FADE_SECONDS` (0,8 s). Con `withAudio` sfuma anche la musica (fase 14).
- **Movimento ridotto**: con `prefers-reduced-motion` le dissolvenze durano al massimo 0,2 s.
- **Musica**: quella di battaglia suona solo quando la battaglia è sullo schermo; con una scena narrativa in onda suona quella della scena. La musica delle scene è descritta nella fase 14.
- **Battaglia e scena** (`app/show/battleLink.ts`, montato nella shell del Master): lo schermo segue la fase della battaglia. Preparare una battaglia lascia in onda la scena; "Inizia battaglia" manda `ENTER_BATTLE`; "Termina scena" (ritorno alla preparazione) manda `EXIT_BATTLE` e si torna alla scena di prima con la sua dissolvenza. Il banner dell'esito fa parte della battaglia, e "Riprendi" resta sulla battaglia.
- **Anteprima del Master**: mostra lo stesso `ProgramScreen`; la barra dice "Schermo nero", "In onda: <scena>" o "In attesa".
- **Nomi**: la sezione "Controllo schermo" si chiama ora "Battaglia" (rotta `battle` dalla fase 13).
- **Demo**: `#/display?demo=scene` gira tra due scene disegnate in SVG (alba e notte), una battaglia e uno schermo nero, un passo ogni 5 s.

## Regia (fase 13)

La home del Master (`features/master/stage/`): tre colonne da 1024 px di contenuto (13,5 rem · scene · 21 rem; da 1280 px 15 rem · scene · 25 rem), alte quanto la finestra; sotto, si impilano. Il design è descritto in DESIGN.md e nel brief `.impeccable/surfaces/src-features-master-stage.md`.

- **Aree** (`AreaColumn`): copertina, nome, numero di scene e un punto rosa dove c'è la scena in onda. Matita e maniglia compaiono al passaggio o al focus; la matita apre al posto della riga nome, copertina (vista solo dal GM) ed eliminazione in due passi. "Nuova" crea un'area e la apre.
- **Scene** (`SceneCard`): miniatura, nome, tipo (battaglia, senza immagine, video) e nota se c'è musica. _Selezionata_ (indigo) e _in onda_ (cornice rosa ed etichetta IN ONDA) sono stati distinti: il clic seleziona soltanto. Doppio clic o Invio sulla card la mandano in onda; su una battaglia fanno quello che fa il pulsante dell'anteprima (prepara, poi inizia), conferma compresa. "Scena" e "Battaglia" creano una scena e aprono il suo editor. Il menu "⋯" della card (`SceneMenu`) modifica, sposta in fondo a un'altra area, duplica (la copia resta nella Regia, selezionata) ed elimina, con lo stesso `DeleteSceneDialog` dell'editor.
- **Anteprima** (`PreviewPanel`): lo stage della scena selezionata e l'unico comando primario, "Manda in onda" (`goLive`). Per una battaglia: "Prepara la battaglia" la carica in campo mentre la scena resta in onda, poi "Inizia battaglia". È l'unico pulsante d'inizio: la barra in alto non ne ha.
- **In onda** (`OnAirPanel`): lo stesso `ProgramScreen` del Display in una cornice rosa, lo stato (scena, battaglia, schermo nero), il passaggio scena ↔ battaglia a battaglia iniziata e "Schermo nero" (icona in alto a destra, `aria-pressed`, tasto B). Sotto il monitor i "Comandi rapidi": Testi, Effetti, Audio e "Aggiungi al volo" (`QuickAdd`), ognuno con il suo popover. L'anteprima flottante è nascosta nella Regia, che ha già il suo monitor. Le fasi 14 e 15 aggiungono qui audio e testi.
- **Stato della pagina** (`regiaStore`): area aperta e scena selezionata, in memoria. Tornando dall'editor la scena resta selezionata (`reveal`). Senza area aperta si mostra quella della scena in onda, poi la prima. Se il GM non ha scelto una scena dell'area, è selezionata quella dopo la scena in onda, o la prima non in onda (`defaultSelection`): "Manda in onda" è sempre a una pressione. Con l'area vuota il pulsante resta al suo posto, disattivato.
- **Trascinamento** (`@dnd-kit`): si riordinano le aree e le scene dell'area. Ogni lista ha il suo contesto (`SortableList`) e l'elemento trascinato non esce dai suoi bordi (`keepInside`), altrimenti la lista si allungherebbe scorrendo all'infinito; per cambiare area a una scena c'è il menu della card. Col mouse si trascina tutta la riga o la card (dopo 6 px, così il clic seleziona ancora); da tastiera si usa la maniglia (Spazio, frecce, Spazio).
- **Scorciatoie**: le frecce scorrono la griglia (le colonne si leggono da `grid-template-columns`), Invio manda in onda la scena selezionata, B mette o toglie lo schermo nero, A apre "Aggiungi al volo". Sono spente mentre si scrive, in un menu o in un dialogo. Sono elencate nel popover "?".
- **Editor** (`scenes/SceneEditorPage`): `EditorHeader` tiene insieme "Torna alla Regia", i comandi (Duplica, Elimina, "Manda in onda") e, sotto, nome, area della scena (cambiarla la sposta in fondo all'altra) e stato del salvataggio. Lo disegna l'editor e non la pagina, perché "Manda in onda" usa la bozza. Poi le parti in schede (`EditorTabs`: quelle non scelte restano montate, nascoste). Tutto si salva da solo. Una scena narrativa ha l'anteprima accanto, o in un dialogo quando manca lo spazio; scegliere un testo lì apre la sua scheda. Per gli incontri, "Carica in Battaglia" porta alla pagina Battaglia.
- **Impostazioni** (`settings/`): la dissolvenza predefinita delle scene e, nell'app desktop, il monitor dello schermo giocatori (con un solo monitor lo dice, invece di nascondere la scelta).
- **Sidebar**: Dal vivo (Regia, Battaglia), Preparazione (Mappe, Incontri, Party, Nemici, Effetti, Orologi), Libreria (Audio, Immagini e video, Font), Sistema (Impostazioni, Informazioni); Alt+1…9 e Alt+0, tranne Mappe, Orologi e Informazioni: le cifre sono dieci.

## Audio di scena (fase 14)

La musica segue ciò che è in onda, con le dissolvenze della scena.

- **Motore** (`infra/audio/audioEngine.ts`): `playMusic(assetId, { loop, fadeIn, fadeOut, crossfade })`. Silenzio → traccia: sale in `fadeIn`. Traccia → silenzio: scende nel `fadeOut` della traccia che esce (ognuna ricorda il suo). A → B: con `crossfade > 0` le due si sovrappongono per quella durata; con 0, A scende nel suo `fadeOut` e B parte dopo, salendo in `fadeIn`. La stessa traccia continua e prende il nuovo `fadeOut`. Un contatore di richieste scarta i file caricati in ritardo. Grafo: tracce e suono dei video → `music` → `silence` (schermo nero) → `master` (muto); effetti → `master`.
- **Cosa suona** (`display/audio/programMusic.ts`): una scena narrativa suona la sua traccia (nessuna: sfuma); lo schermo di battaglia la musica della battaglia (`musicFor`). I tempi sono sempre quelli della scena in onda, anche entrando e uscendo dalla battaglia; senza scena, quelli di sempre (1,5 s). `useProgramAudio` nel Display li applica, insieme a volumi, muto e schermo nero.
- **Schermo nero con la musica**: `blackout.withAudio` porta a zero il canale musica in `BLACKOUT_FADE_SECONDS`; gli effetti restano.
- **Suono dei video** (`display/audio/videoSound.ts`): una scena con `media.videoAudio` toglie il muto al suo video e lo collega al canale musica (`attachElement`), salendo nel `fadeIn` della scena; quando il suo strato inizia a uscire (`useIsPresent`) scende nel `fadeOut`. Il motore arriva da `VideoSoundContext`, che fornisce solo il Display: nelle anteprime del Master i video restano muti.
- **Master**: nell'editor della scena la sezione Musica (traccia, suono del video se l'immagine è un video, Entrata, Incrocio e Uscita, predefinite o proprie; visibili solo se c'è qualcosa da sentire). In Impostazioni i valori predefiniti. Nella Regia l'anteprima dice la traccia della scena selezionata; il monitor In onda dice cosa si sente, e il comando rapido Audio (`LiveSound`) riunisce Silenzia, "Musica spenta con lo schermo nero" e mixer.

## Testi in sovrimpressione (fase 15)

I testi di una scena (`TextOverlay` in `domain/text.ts`): parole, stile (font, grandezza in px dello stage, colore, allineamento, contorno, ombra), punto d'ancoraggio in coordinate 1920×1080 con uno dei 9 ancoraggi, `autoShow` e `autoHideSeconds`.

- **Font** (`display/text/fonts.ts`): nove font inclusi, importati in `main.tsx`. Otto vengono da @fontsource, sottoinsieme latin, licenza OFL (Cinzel, Cormorant Garamond, IM Fell English, Uncial Antiqua, MedievalSharp, Antonio, PT Sans Narrow, Inter). Credit Valley è in `src/fonts`: su npm non c'è, ed è CC0 solo la versione della raccolta di pubblico dominio di Typodermic (quella gratuita desktop non si può includere in un'app). Un font caricato (`asset:<id>`) si registra con l'API `FontFace` sotto la famiglia `fs-font-<id>` la prima volta che serve, una volta per finestra (`app/assets/fontRegistry.ts`, `useFontFamily`); finché non c'è, e se il file non esiste più, vale Cinzel.
- **Display** (`display/text/TextOverlayLayer.tsx`): sopra i programmi e sotto lo schermo nero. Mostra i testi della scena in onda con `textVisibility[id] === true` (solo in modalità scena) e il testo rapido (in basso al centro, in qualunque modalità), in dissolvenza di 0,5 s (0,2 s con movimento ridotto). Un testo va a capo prima di uscire dallo stage.
- **Visibilità**: `GO_LIVE` parte dagli `autoShow`. Lo `autoHide` lo fa il Master (`app/show/textAutoHide.ts`, montato nella shell): un timer per testo visibile, con chiave cue + testo + durata, quindi mostrare di nuovo un testo, rimandare in onda la scena o cambiare la durata fa ripartire il conto. I timer emettono `SET_TEXT_VISIBLE false`, così gli interruttori del Master dicono sempre il vero.
- **Regia**: il comando rapido "Testi" apre un popover con gli interruttori dei testi della scena in onda (1–9) e "Mostra o nascondi tutti" (T: li nasconde tutti se ce n'è uno visibile, altrimenti li mostra); i tasti valgono a popover chiuso. Sotto, il testo rapido (testo, font, tre grandezze, "Mostra ai giocatori"; Ctrl+Invio), salvato in `show.quickText` anche quando è nascosto. L'anteprima della Regia mostra i testi che compaiono con la scena.
- **Editor** (`scenes/texts/`): lo stage accanto all'editor è dove si posizionano i testi. Trascinandoli, l'ancoraggio si aggancia al centro, ai terzi, ai margini di sicurezza (96 px) e agli altri testi (`snapPoint` con `lines` e `rows`); Alt li lascia liberi; le frecce li spostano di 1 px, 10 con Maiusc. Sotto il nome, l'elenco dei testi nell'ordine dei tasti e l'inspector. Cambiare allineamento sposta l'ancoraggio dallo stesso lato.
- **Font** (`/master/fonts`): i font inclusi con un campione e lo scaffale dei font caricati, ciascuno col suo campione.
- **Popover**: il pannello ora è `position: fixed`, sotto o sopra il pulsante, sempre dentro la finestra, così la colonna con lo scroll della Regia non lo taglia più.

## Import/export (fase 16)

Un file `.leaf` è uno zip (`fflate`): `manifest.json` e un file `assets/<id>` per ogni asset, salvati senza ricomprimere (immagini, video e audio sono già compressi). Codice in `app/library/transfer/`.

- **Manifest** (`leafFile.ts`): `format: 'leaf-screen'`, `version: 1`, `scope` (`areas` o `backup`), aree, scene, schede, effetti personalizzati, metadati dei file e, solo nei backup, le impostazioni (suoni, tempi delle scene, aspetto e posizione del party sulle mappe; il monitor no, è del dispositivo). Validato con Zod; i problemi (`notLeaf`, `newer`, `invalid`, `missingFile`) diventano un `LeafFileError`.
- **Export** (`exportLibrary.ts`): un'area porta le sue scene, le schede usate dalle sue battaglie, gli effetti personalizzati delle loro abilità e ogni file che tutti questi mostrano o suonano (`references.ts`); il backup porta tutto. Nome del file: l'area in slug (`porto-di-nerea.leaf`) o `leaf-screen-backup-AAAA-MM-GG.leaf`.
- **Import** (`importLibrary.ts`): ogni elemento prende un id nuovo, quindi nulla viene sovrascritto, e ogni riferimento lo segue: area delle scene, schede di party e nemici, chiavi del layout (`party:<id>`, `enemy:<id>:<n>`), effetti delle abilità, file di copertine, scene, testi (font), schede, effetti e suoni. Un riferimento a qualcosa che il file non porta cade (un'immagine diventa nessuna, un font torna Cinzel). I file si riconoscono dal contenuto (SHA-256 con `crypto.subtle`; si calcola solo per i file della libreria con la stessa dimensione), le schede e gli effetti identici dal contenuto: reimportare non duplica nulla tranne aree e scene. Le aree vanno in fondo. Tutto si scrive in una transazione Dexie, dopo aver calcolato gli hash (fuori dalla transazione, che non sopporta promesse non Dexie). Le impostazioni del backup si applicano solo se il master lo chiede.
- **Dove**: "Esporta area" nel modulo di modifica dell'area (Regia); in Impostazioni → Backup e trasferimento "Esporta tutto" e "Importa un file .leaf", che mostra cosa contiene prima di importare e poi porta alla prima area importata. La Regia vuota rimanda lì. Il salvataggio passa da `saveLeafFile`: nell'app desktop il dialogo nativo (IPC `file:save-leaf`, il main scrive il file), nel browser un download.
- **Limiti**: lo zip si costruisce e si legge in memoria, nel thread della pagina. Va bene per librerie da qualche centinaio di MB; per video molto grandi servirebbe uno zip in streaming.

## Libreria per entità e riferimenti ai file (fase 19)

- **Un modulo per entità** in `app/library/`: `units`, `areas`, `scenes`, `assets`, `effects`, `settings`. `library.ts` li compone nello stesso oggetto `library` di prima.
- **Riferimenti ai file** (`domain/assetRefs.ts`): una funzione per entità (`mapSceneAssets`, `mapUnitAssets`…) visita ogni riferimento a un file e dice cosa diventa. La usano il conteggio degli usi, la cancellazione, l'export e l'import: un riferimento nuovo si aggiunge solo lì.
- **Hook dei file** in `app/assets/`. Le pagine non leggono mai il database direttamente: lo vieta il lint.

## Incontri e dissolvenza unica (fase 20)

- **Incontro** è il nome delle battaglie preparate (`Encounter`, `kind: 'battle'`): prima si chiamavano scene. Restano nella tabella `scenes`, perché condividono con le scene nome, area, ordine, export e riferimenti ai file.
- **Area facoltativa.** `areaId` può essere `null` per scene e incontri. Le scene senza area stanno nella Regia sotto "Senza area" (la riga compare solo se ce ne sono); gli incontri senza area solo nella loro sezione. IndexedDB non indicizza `null`: `listScenes(null)` le cerca riga per riga.
- **Sezione Incontri** (`master/encounters`): tutti gli incontri con la loro area, "Nuovo incontro" e "Prepara". Un incontro legato a un'area compare anche tra le sue scene.
- **Richiamo rapido** (`stage/EncounterPicker`): dalla Regia, pulsante "Richiama incontro" o tasto I, qualche lettera, Invio. L'incontro è selezionato e preparato, da qualsiasi area; "Inizia battaglia" lo manda in onda.
- **Eliminare un'area** chiede se eliminare anche le sue scene o tenerle senza area. I suoi incontri restano sempre.
- **Una sola dissolvenza** per ogni cosa (`fadeSeconds`). In un cambio vale quella di chi entra; se non entra nulla, quella di chi esce. `ShowState.fadeSeconds` dice quanto dura il cambio in corso, quindi il Display non deve calcolarlo. Il motore audio riceve `playMusic(id, { loop, fade })`.
- **Niente schermata di attesa.** Senza scena né battaglia lo schermo è nero (`programOf` → `black`); durante la preparazione resta la scena.
- **Migrazioni** (`domain/legacy.ts`, condiviso): Dexie v5, battaglia v10, show v2, protocollo v3, `.fable` v2 che legge anche la v1. Delle tre dissolvenze della musica si tiene l'incrocio, poi l'entrata, poi l'uscita.

Le sezioni sopra che parlano di schermata di attesa, `LOAD_SCENE`/`END_SCENE` e tre dissolvenze descrivono le fasi in cui sono nate.

## Inquadratura e titolo (fase 21)

- **Inquadratura** (`domain/framing.ts`, dentro `SceneMedia`): spostamento, zoom, rotazione e ribaltamenti attorno al centro, partendo dall'immagine che copre lo schermo. Si regola in un editor a tutta finestra (`master/scenes/framing`). `BackgroundMedia` la applica con un `transform` e `overflow: visible`, così rimpicciolendo si rivede ciò che la copertura tagliava (richiede Chromium). Cambiare immagine la azzera. «Copri sempre lo schermo» (`coverFraming`) e la griglia sono aiuti dell'editor, non dati della scena: si salva solo l'inquadratura risultante.
- **Blocco titolo** (`domain/heading.ts`): titolo e sottotitolo insieme, accanto ai testi liberi che restano. Nel suo aspetto `null` significa "come nelle Impostazioni" (`ShowDefaults.heading`); per l'allineamento significa "dal lato della posizione". `resolveLiveScene` risolve tutto prima della messa in onda.
- **Visibilità**: sta in `textVisibility` sotto `HEADING_ID`, quindi `SET_TEXT_VISIBLE`, il tasto T e il timer dei testi valgono anche per lui; il tasto 0 agisce solo su di lui.
- **Tempi**: il ritardo di comparsa lo applica il Display, una volta per messa in onda; quando un titolo temporizzato va via lo decide il Master (`textAutoHide`: ritardo + dissolvenza + permanenza). Al cambio di scena il titolo svanisce insieme al resto.
- Scene e impostazioni precedenti si leggono senza migrazione: i campi nuovi hanno un valore predefinito nello schema.

## Audio (fase 22)

- **Tre livelli** (`domain/audio.ts`): la traccia nella libreria (`AssetMeta.track`: uso come musica o ambientale, etichette, volume, loop, dissolvenza) → il collegamento della scena o dell'incontro (`SceneAudio`, solo ciò che cambia) → ciò che suona adesso (`LiveAudio`). `resolveAudio` unisce i primi due in un `AudioPlan`, che viaggia con la scena in onda e con la battaglia.
- **Stato autorevole**: `ShowState.audio` contiene la musica in corso e le istanze ambientali; il Display esegue e basta. Un nuovo `run` significa ripartire, anche con la stessa traccia.
- **Cambi di contesto** (`enterPlan`, pura): restano la musica se è quella predefinita di entrambe le parti e gli ambientali collegati a entrambe, contando le copie. Tornando da un incontro la musica riparte sempre. `updatePlan` applica alla scena in onda solo ciò che è cambiato nella modifica, senza toccare le regolazioni dal vivo.
- **Caso e tempo** arrivano da fuori (`AudioEnv`): lo sfasamento delle copie e il seme delle pause si decidono nel Master.
- **Motore** (`infra/audio`): quattro canali; le tracce si decodificano in memoria (loop esatti al campione), quelle oltre 5 minuti si leggono in streaming, con un possibile minuscolo stacco al loop. Una musica nuova sfuma quella di prima solo quando è pronta.
- **Mixer** (`master/audio/Mixer`), dalla Regia e dalla Battaglia. Accende, spegne e regola le tracce della scena o dell'incontro e quelle aggiunte al volo; le regolazioni valgono fino al cambio di scena.
- **Aggiungi al volo** (`master/stage/QuickAdd`): qualunque file della libreria, o uno nuovo, su ciò che è in onda. Una traccia aggiunta ha `linkId: null` e finisce al cambio di contesto; un effetto aggiunto è uno che la scena non ha, e sta davanti ai suoi (`setLiveEffect`). Un file ancora in caricamento quando cambia il `cue` va solo in libreria.
- **Tieni nella scena** (`app/show/keepInScene`): scrive nella scena in onda un solo elemento, com'è in quel momento, salvando solo ciò che differisce dalla libreria (`keepMusic`, `keepAmbient`). La musica prende la stella solo se la scena non ne aveva nessuna. Alla rilettura della scena `updatePlan` lega ciò che suona al nuovo collegamento, senza farlo ripartire. Gli incontri non cambiano mai dal vivo.
- La musica di fine battaglia la avvia il Master (`battleLink`), come ogni altra.
- **Migrazioni**: Dexie v6, battaglia v11, show v3, protocollo v4, `.fable` v3 (legge v1 e v2).

## Effetti d'ambiente e transizioni (fase 23)

- **Modulo `src/effects`**: autonomo, il lint gli vieta ogni altro livello. Contiene PixelFx copiato in `pixelfx/` (commit fissato, licenze, modifiche dichiarate file per file) e i componenti che lo disegnano. Ogni effetto è un chunk a sé, caricato al primo uso e messo in cache dal service worker.
- **Varianti**: gli effetti meteo originali scuriscono l'immagine e disegnano il terreno; i nostri no. Braci, polvere, luce di torcia e lampi sono nuovi; la vignetta è CSS.
- **Disegno** (`PixelCanvas`): 320×180 ingrandito sei volte, a 30 fps sullo schermo giocatori e a 10 nelle anteprime del Master (`EffectsFpsContext`), perché le due finestre condividono il thread. Con "riduci movimento" gli effetti stanno fermi e le transizioni non ci sono.
- **Stato** (`domain/ambience.ts`): un effetto è acceso o spento, con la sua opacità. `ShowState.effects` è ciò che si vede ora; `SET_EFFECTS` lo cambia dal vivo in 2 s, con quelli della scena nel loro ordine e quelli aggiunti al volo davanti (`setLiveEffect`). Al cambio di contesto gli effetti seguono la dissolvenza dell'immagine. L'ordine dell'elenco salvato va dal fondo al primo piano; l'editor della scena (`EffectsPickList`) lo mostra al contrario, col primo piano in cima.
- **`AmbienceLayer`** sta sopra la dissolvenza tra i programmi: un effetto comune a due scene non si interrompe. Per lasciare i pannelli della battaglia sopra gli effetti, `BattleScene` è divisa in `BattleField` e `BattleHud`.
- **Transizioni**: solo entrando in un incontro (dell'incontro, o predefinita nelle Impostazioni). Il contenuto cambia quando lo schermo è coperto, a un tempo misurato per ognuna (`TRANSITION_COVERED_AT`).
- Lo scaffale `overlay` contiene i WEBM con trasparenza del GM.

## Intro degli incontri (fase 24)

- **Fase `intro`** della battaglia, tra preparazione e combattimento: esiste solo se l'incontro ha una traccia di intro di durata nota. La proiezione non manda combattenti e il dominio rifiuta ogni comando tranne fine dell'intro, volumi e "Termina incontro" (`INTRO_PLAYING`).
- **Chi decide la fine** è il Master (`app/show/battleTimer`), dalla durata del file: riprende dal punto giusto dopo un ricaricamento e non dipende dal Display.
- **Suono**: `LiveAudio.intro` suona, `LiveAudio.music` è ciò che la seguirà. Il motore programma la musica sull'orologio di Web Audio per l'istante esatto in cui l'intro finisce, senza dissolvenza; una musica scelta nel frattempo prende il suo posto. La musica di prima svanisce nel tempo indicato dall'intro.
- L'intro comincia insieme alla transizione d'ingresso. Il suono di "Inizio battaglia" si sente quando entrano i combattenti.

## Motore degli effetti (fase 25)

`src/effects` recita composizioni e non sa niente del gioco.

- **`StudioEffect`** (`core/model.ts`): clip su una timeline, preparata con un solo chi agisce e un solo bersaglio. Un'immagine (`px:` pixel art, `svg:` disegno, `video:` file, `field:` lampo, oscuramento, terremoto) va su chi agisce, in transito, sul bersaglio o sul campo; anche movimenti e suoni sono clip. `impactMs` è quando arriva l'esito, `staggerMs` il tempo tra un bersaglio e l'altro.
- **`planEffect`** (`core/plan.ts`) la stende su chi c'è davvero: specchiata se l'azione va a sinistra, ripetuta per ogni bersaglio. Display e Studio recitano lo stesso piano (`planOnStage`) con `EffectPlayer`, che segue l'orologio che riceve e può tornare indietro.
- **Regista del Display** (`sequencer.ts`): percorre il piano, tra movimenti, suoni e impatti. Anche i disegni integrati e "nessun effetto" sono composizioni (`display/effects/effectOf.ts`); un effetto eliminato si comporta come "nessun effetto".
- **Più colpi** (`Action.sequence`): un'abilità con `iterations` chiede un bersaglio per colpo, anche lo stesso. Il costo si paga una volta. `ACTION_PERFORMED.split` dice quanti degli eventi che seguono sono del costo e di ogni colpo; quello che resta (KO, status) arriva alla fine, e fino ad allora chi è a 0 PV si vede in piedi. Il Display copia soltanto i valori degli eventi (`patchBattle`): lì non ci sono regole.
- **Suoni**: quello dell'azione sostituisce quelli della timeline; senza né l'uno né gli altri valgono le impostazioni.
- **Dati vecchi**: un effetto da video diventa una composizione che si vede uguale (`core/legacy.ts`), in Dexie v7 e nei file `.fable` v4. Eliminare un file toglie le clip che lo usavano, mai l'effetto.
- **Effetti esclusi**: 21 effetti di PixelFx ridisegnano il suo manichino e non si adattano agli sprite (vedi `pixelfx/README.md`).

## Effect Studio (fase 26)

Sezione Effetti (`#/master/effects`), in `features/master/studio`. Sta dentro la plancia e non in una rotta a parte: aprendolo durante una partita, il collegamento con lo schermo giocatori resta attivo.

- **Libreria** (`EffectsPage`): elenco con filtro per tipo, duplica, elimina.
- **Editor** (`EffectEditor`): salva da solo; anteprima, timeline e pannello della clip scelta.
- **Anteprima** (`StudioStage`): stesso palco e stesso piano della battaglia. Chi agisce e i bersagli si trascinano; numero di bersagli, verso e immagini stanno in `previewCast` e non si salvano. Per gli effetti a più colpi si prova anche il numero di colpi.
- **Orologio** (`studioClock.ts`): scorre, si ferma, va dove lo si trascina. Per questo i disegni SVG non usano Motion: `Timed` calcola i fotogrammi dal tempo ricevuto.
- **Timeline**: una riga per clip, i movimenti in una sola. Clip, durata, impatto e momento mostrato si trascinano o si spostano con le frecce (Shift: 10 volte tanto).
- **Catalogo** (`EffectBrowser`): 166 effetti di PixelFx per categoria, disegni, effetti di campo e video, ognuno in movimento. `clipFor` propone punto e durata; la prima immagine sistema anche impatto e ritorno.
- **Colori**: la tinta gira tutta la palette, oppure si cambia un colore alla volta.
- **Scelta nelle abilità**: `EffectSelect` mette prima gli effetti del tipo adatto e mostra quelli a più colpi solo alle abilità che colpiscono più volte.

## Effetti pronti e condivisione (fase 27)

- **Effetti pronti** (`src/effects/core/ready.ts`): 30 composizioni, almeno una per tipo, di cui tre a più colpi. Sono codice e non righe di libreria: le abilità li citano con `ready:<id>`, i nomi stanno nei testi (`readyEffects`). "Personalizza" ne crea una copia nella libreria.
- **Scelta** (`EffectSelect`): prima quelli adatti all'abilità (tipo Cura se cura PV o recupera PM, altrimenti il suo elemento), poi quelli del GM, i pronti e i disegni.
- **Colpi da mischia**: PixelFx li disegna da chi colpisce; `reach` dice quanto più avanti sta il bersaglio, e `planEffect` li arretra di altrettanto.
- **Condivisione**: un `.leaf` con `scope: 'effects'` porta un effetto con i suoi file. Si importa dalle Impostazioni come gli altri.

## Licenza e avvisi (fase 28)

L'app segue la Fabula Ultima Third-Party Tabletop License 1.0 (copia in `docs/licenses/`) come opera "Compatible with".

- **Avvisi** (`about/AboutPage.tsx`): nella pagina Informazioni, con versione, contatti e logo "Powered by Fabula Ultima" (per permesso scritto di Need Games). Lo schermo giocatori non li mostra.
- **Link esterni** (`electron/externalLinks.ts`): licenza, pagina del progetto e segnalazioni sono gli unici indirizzi che l'app desktop apre nel browser di sistema.
- **Crediti** (`about/credits.ts`): nome e licenza di librerie e asset. Un test controlla che ogni pacchetto di `package.json` sia lì o tra gli strumenti di sviluppo.
- **Licenze dei componenti**: `licenses/libraries.md` lo scrive la build (`build.license` di Vite) e comprende i font; `pixelfx.txt` e `credit-valley.txt`, in `public/licenses/`, sono scritti a mano, perché quei componenti sono copiati nel codice; `other-libraries.txt` copre ciò che la build non vede (Electron, electron-updater, Tailwind CSS, Workbox, vite-plugin-pwa). Si leggono anche offline.

## Leaf Screen (fase 29)

Il progetto si chiama **Leaf Screen**: "Fable" era troppo vicino a "Fabula", che la licenza vieta nel titolo, e al marchio di un'altra serie di giochi.

- **Nessuna compatibilità con i nomi di prima**, perché l'app non era ancora usata da nessuno. Chiavi, database, canale, `appId` e origine `app://leaf-screen` partono da zero, e i dati salvati come `fable-screen` o `fu-battle` non si leggono.
- **File `.leaf`**: `format: 'leaf-screen'`, versione di nuovo 1. I `.fable` sono rifiutati.
- **Aggiornamenti interni** (versioni Dexie, `domain/legacy.ts`): restano come erano. Da qui in poi ogni cambio di formato richiede di nuovo la sua migrazione.

## Temi (fasi 31–34)

- **Colori per ruolo** (`src/styles/tokens.css`): i componenti usano classi come `bg-panel`, `text-ink` o `bg-command`, che dicono a cosa serve un colore. Il valore sta solo lì. `shared/theme/tokens.test.ts` fallisce se in `app`, `features` o `shared` ricompare una classe della tavolozza di Tailwind o un esadecimale; le poche eccezioni (demo, sagome, fondale) sono elencate nel test.
- **Tema** (`shared/theme`): stile, finitura, tavolozza e modo (scuro, chiaro, come il computer), uno solo per tutta l'app, in `localStorage`. `startTheme()` lo scrive come `data-style`, `data-finish`, `data-palette` e `data-mode` su `<html>` prima del primo render. L'altra finestra lo segue con l'evento `storage`, come la lingua: il protocollo non cambia, ma uno schermo giocatori su un altro computer avrebbe un tema suo.
- **Tavolozze** (`src/styles/palettes.css`): per ognuna i grigi della plancia, i colori del comando e quelli della finestra di gioco. `palettes.test.ts` controlla i contrasti in entrambi i modi e che il comando non somigli a un segnale (in onda, PV, Crisi, KO).
- **Stili** (`src/styles/styles.css`): un blocco di variabili per stile (forma degli angoli, raggi, bordo e rilievo della finestra, motivo, fregi, font dei nomi), lette dalle superfici condivise. Niente selettori discendenti: così le miniature nelle Impostazioni hanno uno stile loro, purché lo stesso elemento porti `data-style`, `data-finish` e `data-palette`. Gli angoli usano `corner-shape`, che focus, bordi e ritagli seguono; dove manca (prima di Chrome 139) restano tondi. I fregi sono un `::before` con `mask`, nel colore della cornice: le finestre strette li rimpiccioliscono con `--ornament-zoom: var(--ornament-tight)`, quelle con comandi negli angoli li tolgono con `--ornaments: none`.
- **Finitura** (`src/styles/finish.css`): morbida o pixel, per ogni stile. Come gli stili è fatta solo di variabili e viene dopo di loro: la finitura pixel ridisegna angoli, ombre, gradienti e fregi su una griglia di 3px, usa Jersey 10 e rende quadrate le forme tonde.
- **Font di gioco** (`src/index.css`): stili e finitura scrivono solo `--game-font-*`. Le mettono in uso `.jrpg-window` e `.game-fonts` (le radici dello stage). La plancia legge sempre `--console-font-*`, e `.floating` le rimette nei popover aperti da una finestra di gioco.
- **Icone pixel** (`shared/ui/pixelIcons.ts`): sezioni del menu, status e cursore, un carattere per quadretto, disegnate da `PixelIcon`. Le icone Lucide restano e prendono solo tratti squadrati.
- **Cambio di stile**: porta la tavolozza per cui lo stile è disegnato, a meno che il GM ne abbia scelta un'altra (`paletteWith`).
- **Font degli stili** (`src/fonts/styles.css`): uno per stile e uno per la finitura pixel, ridimensionato perché un nome occupi circa lo spazio che ha in Cinzel. La build elenca solo le licenze dei pacchetti importati da JavaScript: quelle di questi font stanno in `public/licenses/style-fonts.txt`, e un test controlla che non ne manchi una.
- **Chiaro e scuro**: ogni ruolo è `light-dark(chiaro, scuro)` e sceglie il browser secondo `color-scheme`. La classe `scheme-dark` tiene scura un'area qualunque sia il modo: stage, monitor, card del campo e finestre di gioco. La build non deve riscrivere `light-dark()` per i browser più vecchi (`cssTarget` in `vite.config.ts`): servono Chrome 123, Firefox 120 o Safari 17.5.
- **Backup**: il tema viaggia con suoni e tempi, e si applica solo se il GM lo chiede. Nei file di prima manca, e il tema resta com'è.
- **Superfici condivise** (`index.css`): `panel`, `card`, `floating`, `field` e `control` decidono come si disegna una superficie della plancia, `jrpg-window` la finestra di gioco. Le pagine aggiungono solo misure e spazi.
- **Due colori sullo stesso elemento**: tra due classi dello stesso tipo vince quella che viene dopo nel CSS, non nel codice. Chi cambia il colore di un `Button` da fuori usa `!`.

## Schede dei nemici e Studio (fase 35)

- **Profilo** (`domain/profile.ts`): un nemico può avere livello, rango, specie, tratti, caratteristiche, difese, affinità e, solo per il GM, iniziativa, cattivo, fasi, parti, immunità agli status e voci di testo in tre sezioni (regole speciali, equipaggiamento, note). `derivedStats` ne ricava PV, PM, difese e iniziativa; l'editor scrive PV e PM sulla scheda a ogni modifica, così il resto dell'app continua a leggere `maxHp` e `maxMp`. Senza profilo (`null`) la scheda resta com'era, con i numeri scritti a mano. Le abilità hanno testo, prova, bersaglio e durata, solo da leggere: le azioni non li usano.
- **Importazione da JSON** (`app/library/transfer/creatureFile.ts`): legge le creature esportate dagli strumenti della community. Lo schema Zod è indulgente: ciò che manca o ha un tipo strano vale "non detto". Servono solo livello e caratteristiche. Danno e bonus alla prova si calcolano una volta, all'importazione, e poi si cambiano a mano. Armatura, scudo e armi diventano voci col solo nome: i loro numeri sono già nelle difese, nell'iniziativa e negli attacchi. Restano fuori immagine, autore, lingua, costi in punti abilità e i tag oltre il primo. Ogni file crea una scheda nuova; compagni e veicoli sono rifiutati.
- **Studio** (`domain/study.ts`): la finestra sta in `ShowState.study`, non nella battaglia, quindi non aspetta il sequencer. Contiene una copia con solo ciò che il livello rivela: 1 rango, specie, PV e PM massimi; 2 tratti, caratteristiche, difese e affinità; 3 attacchi e incantesimi. Tutto il resto non parte mai dal Master: il GM lo legge nella Scheda del Dettaglio (`SheetSummary`), che usa `studyAbility` e `AbilityFacts` come la finestra dei giocatori. Il livello raggiunto resta in `BattleState.studied`, per scheda, fino a fine incontro, e non arriva ai giocatori.
- **Scorrimento alla cieca**: `studyEntries` elenca le voci, `SET_STUDY_ENTRY` porta la scelta in cima. `splitText` divide i testi lunghi in parti che entrano nella finestra, così anche la fine si raggiunge. Il Display non deve rispondere nulla al Master.
- **Sequencer**: gli aggiornamenti senza eventi in coda si fondono in uno. Prima, scorrere o muovere un volume durante un'azione poteva far saltare la sequenza di quella dopo.
- **Chiusura**: la finestra si chiude con una scena in onda, all'uscita dalla battaglia e all'esito. È una copia: se la scheda cambia mentre è aperta, si aggiorna premendo di nuovo il livello.
- **Versioni**: battaglia v13, show v4, protocollo v6. Dexie e `.leaf` non cambiano: bastano i valori predefiniti dello schema.

## Iniziativa (fase 36)

- **L'ordine non si salva** (`domain/initiative.ts`). `BattleState.initiative` tiene solo chi ha vinto l'iniziativa, il round, i turni svolti e quelli del round appena chiuso. `turnOrder` calcola il resto: i turni svolti, poi i restanti alternati; finita una fazione, l'altra prosegue. Così KO, rimozioni, arrivi e rianimati cambiano il tracker senza codice dedicato.
- **Turni per round**: `Combatant.turns`. Lo dice il rango (`rankTurns`: soldato 1, elite 2, campione N); per i nemici senza profilo è un campo della scheda o del modulo "Al volo". Il party ha un turno.
- **Chi può prendere il turno** lo decide `turnBlock`: no se è KO, se tocca all'altra fazione o se ha finito i suoi. `PERFORM_ACTION` con `takesTurn` e `TAKE_TURN` ("Salta turno") occupano il posto solo se si può; altrimenti l'azione si esegue e il tracker resta fermo. La plancia avvisa prima (`TurnNotice`). Le azioni del GM senza attore non lo toccano mai.
- **Fine del round**: `applyCommand` avvolge il riduttore e chiama `settleRound` a comando concluso. I comandi composti usano il riduttore interno, quindi un round non si chiude a metà azione.
- **`FREE_LAST_TURN`** libera l'ultimo posto, anche tornando al round appena chiuso. Non è un annulla: PV, PM e status restano.
- **Azioni comuni** (`master/action/commonActions.ts`): Guardia, Obiettivo, Studio ed Equipaggiamento sono azioni con un attore e nessun bersaglio, in un clic. Intralcio passa dal compositore. Il pulsante che mostra la scheda ai giocatori si chiama "Finestra di Studio", per non confonderlo con l'azione.
- **Azioni senza bersagli**: lo store le pubblica anche se lo stato non cambia, e il sequencer applica lo stato finale alla fine della sequenza, perché non c'è un impatto.
- **Display** (`hud/TurnTracker.tsx`): il posto si riempie all'impatto, come le barre; il round finito resta per 1,2s. La striscia della plancia usa lo stesso `TurnTrack`.
- **Versioni**: battaglia v14, protocollo v7. Dexie e `.leaf` non cambiano: basta il valore predefinito dello schema.

## Incontri in onda come le scene (fase 37)

- **Un solo comando.** `START_ENCOUNTER` (`app/show/startEncounter`) sostituisce `LOAD_ENCOUNTER` e `START_BATTLE`: "Manda in onda" schiera tutti e la battaglia prende lo schermo, passando dall'intro se c'è. La fase `preparation` diventa `idle`, cioè nessuna battaglia. Il GM va alla pagina Battaglia e la Regia seleziona già la scena dopo l'incontro (`useSendEncounter`).
- **`encounterId`**: la battaglia ricorda da quale incontro viene. Da lì il segno IN ONDA sulla card.
- **Una battaglia alla volta.** Con una battaglia in corso, intro compresa, un altro incontro non parte (`BATTLE_IN_PROGRESS`). Una terminata, col banner ancora su, viene sostituita: `startEncounter` riporta prima PV e PM del party sulle schede, così entrano con quelli nella battaglia nuova. `battleLink` distingue l'avvio da "Riprendi battaglia" perché chi riprende ha gli stessi combattenti.
- **Una scena sopra una battaglia in corso** chiede conferma (`stage/sendScene` e `InterruptBattleDialog`, montato nella shell perché si manda in onda anche dall'editor). Se il GM accetta, `goLive` manda in onda la scena e **poi** chiude l'incontro, senza esito: in quest'ordine lo schermo non ripassa dalla scena di prima. Lo switch scena/battaglia del monitor non è una messa in onda: non chiede e non chiude nulla.
- **Il banner ha un tempo.** `outcomeSeconds` sta nelle Impostazioni (10 s) e, se diverso, nell'incontro. `END_BATTLE` riceve l'ora e salva `closesAt`, non i secondi rimasti, così dopo una ricarica il conto riprende dal punto giusto. `app/show/battleTimer` (prima `introTimer`) chiude l'intro e la battaglia terminata; riprendere o lanciare un altro incontro lo annulla.
- **Comandi di fine** nella pagina Battaglia (`screen/BattlePhaseControls`), non più nella barra in alto e senza conferme: esito, o fine senza banner; poi "Riprendi battaglia" e "Chiudi subito". Quando l'incontro si chiude, da questa pagina si torna in Regia; dalle altre il GM non viene spostato. Senza battaglia la pagina elenca gli incontri.
- **Via**: richiamo rapido (tasto I), battaglie improvvisate senza incontro ("Schiera" resta per i rinforzi), decodifica anticipata dell'audio.
- **Versioni**: battaglia v15, show v5, protocollo v8. Dexie e `.leaf` non cambiano: basta il valore predefinito dello schema. **Eccezione alla regola delle migrazioni**, decisa perché l'app non è ancora pubblicata: una battaglia o uno show salvati da una versione precedente si scartano, e `migrations.ts` non c'è più. La libreria non è toccata. Dalla prossima modifica le migrazioni servono di nuovo.

## Riposo del party (fase 38)

- **Dove**: "Comandi di gioco" sotto le aree della Regia (`stage/GameCommands`), una lista pronta per altri comandi. Prima era nella pagina Party.
- **Impostazioni** (`domain/rest.ts`, in `ShowDefaults.rest`): una sola scelta per tutta l'app, salvata e portata nei backup con le altre. Senza dissolvenza conta solo la durata del messaggio; con la dissolvenza servono musica, tempi di entrata e uscita, e se mostrare il messaggio sul nero.
- **Avvio** (`app/show/rest.ts`): `startRest` riporta il party al massimo sulle schede e manda `START_REST` con il riposo già risolto (`resolveRest`): traccia, volume, inizio e fine. Non parte con una battaglia in campo, con un riposo già in corso, o se la dissolvenza non ha una musica di durata nota, perché non si saprebbe quando finisce.
- **`ShowState.rest`** sta accanto a ciò che è in onda e non lo cambia. `useRestTimer` manda `END_REST` a `endsAt`, anche dopo una ricarica del Master. Lo schermo inizia lì la dissolvenza in uscita.
- **Schermo nero, niente messe in onda**: finché `isResting` è vero, `goLive` e `startEncounter` rifiutano, da qualunque comando arrivino. Il messaggio senza dissolvenza invece non blocca nulla: `GO_LIVE` ed `ENTER_BATTLE` lo tolgono.
- **Audio** (`audioEngine.setRest`): musica, ambientali e suono dei video passano da un gain in più, `scene`, che scende con la dissolvenza in entrata e risale con quella in uscita; intanto continuano a scorrere. La musica del riposo ha un canale suo, al volume della musica. Uno schermo aperto a metà entra nel punto giusto, come per l'intro.
- **Versioni**: protocollo v9. Dexie, `.leaf` e show non cambiano: basta il valore predefinito dello schema.

## Esiti configurabili (fase 39)

- **Ogni esito ha testo e durata suoi**, vittoria e sconfitta anche la musica (`domain/outcome.ts`). Due livelli: gli esiti generali (`ShowDefaults.outcomes`, la musica resta in `SoundSettings.outcomes`) e quelli dell'incontro (`Encounter.outcomes`), dove testo vuoto e `null` vogliono dire "come nei generali". Una musica senza file è una scelta: silenzio.
- **Quando si decidono**: `startEncounter` risolve testi e durate (`resolveOutcomes`) e la battaglia li tiene in `BattleState.outcomes`, quindi cambiarli a battaglia in corso vale dalla prossima. La musica si legge dalla libreria alla fine (`outcomeMusic`), come prima. Se il file di un incontro viene eliminato, torna quella generale.
- **`END_BATTLE`** senza testo prende quello configurato per quell'esito; un personalizzato vuoto è valido solo se ne ha uno.
- **Dove**: pulsante "Esiti" nella pagina Incontri (`outcomes/OutcomesDialog`) e scheda "Esiti" nell'editor dell'incontro, con gli stessi riquadri (`OutcomeCards`). I campi in Impostazioni e in Audio non ci sono più.
- **Versioni**: Dexie v8, battaglia v16, protocollo v10. L'unica durata di prima (`outcomeSeconds`) diventa quella di ogni esito, anche nei file `.leaf` già esportati: `LEAF_VERSION` resta 1, perché un'app precedente li legge ancora (ignora gli esiti). Una battaglia salvata prima della v15 si scarta, come già deciso.

## Fine automatica (fase 40)

- **Regola** (`domain/outcome.ts`): vittoria e sconfitta hanno `auto` e `delaySeconds`, nei generali (accesa, 3 s) e nell'incontro (`null` = come nei generali). `autoOutcome(state)` è l'esito ovvio, se il suo `auto` è acceso. Fuga e personalizzato restano al GM.
- **Conto alla rovescia** (`features/master/screen/autoEnd.ts`, montato nella shell): parte quando un lato va tutto KO **mentre si combatte**. Un party che entra già a terra, una battaglia ripresa o una ricarica della plancia non lo fanno partire: resta il comando a mano.
- **Dopo l'animazione**: lo schermo non risponde alla plancia, quindi è lei a calcolare quanto dura ciò che i giocatori stanno vedendo, con lo stesso piano del Display (`sequenceMs`). Le azioni si sommano, perché il Display le mette in coda; con "riduci movimento" durano zero. Per questo sta in `features/master`: `app` non può usare il Display.
- **Fermarlo**: "Continua a combattere" manda `SET_AUTO_END`, che vale solo per la battaglia in corso. Rinforzi e cure lo annullano; un'altra azione lo allunga; con "Termina battaglia" aperto aspetta e poi riparte da capo.
- Alla scadenza manda il solito `END_BATTLE` senza testo: banner, musica e ritorno in scena non cambiano.
- **Versioni**: nessuna nuova, bastano i valori predefiniti dello schema. Anche gli incontri già salvati finiscono da soli.

## Disposizione del party (fase 41)

- **Una sola per tutti gli incontri**, sulla scheda (`Unit.formation`: posizione, livello, specchio) e non in una tabella a parte: segue esportazione, importazione ed eliminazione della scheda. `combatantFromUnit` la applica, quindi vale anche per chi entra da "Schiera".
- **`Unit.fielded`**: chi scende in campo di default. Si cambia dall'elenco del Party e dalla scheda.
- **Pagina Party → "Disposizione incontro"** (`library/PartyLayoutEditor`): la stessa anteprima live degli incontri, senza nemici. `SceneLayoutEditor` non sa più cosa dispone: riceve un layout e una funzione che ne fa una battaglia. Chi viene nascosto conta come assente (la formazione automatica si richiude) e solo lì: non si salva.
- **Chi scrive cosa**: `saveFormations` e `setFielded` toccano solo il loro campo; l'editor della scheda salva con `saveSheet`, che li rilegge dal database. Così un autosalvataggio in ritardo non riporta indietro una posizione.
- **Versioni**: nessuna nuova, bastano i valori predefiniti dello schema.

## Incontri: solo nemici, etichette e tabella (fase 42)

- **L'incontro non sa più chi del party combatte.** `Encounter` perde `partyUnitIds`; il layout ha solo chiavi `enemy:` (l'anteprima del Party usa le `party:` senza salvarle). `sceneCombatants(scene, partyIds, …)` e `startEncounter(scene, partyIds)` ricevono i personaggi a parte.
- **"Manda in onda" chiede chi scende in campo** (`scenes/PartyDialog`, montato una volta nella shell, aperto da `useSendEncounter`): parte da `Unit.fielded` e non lo cambia. Non si apre se il party è vuoto (l'incontro parte subito), né con una battaglia o un riposo in corso. Sotto il banner di una battaglia finita mostra i PV del campo, non ancora tornati sulle schede.
- **Etichette** (`domain/labels.ts`): parole libere sull'incontro, 12 al massimo da 30 caratteri. Non c'è un registro: un'etichetta esiste finché un incontro la usa. Le maiuscole non contano, e chi la riscrive prende la grafia già in uso.
- **Pagina Incontri** (`encounters/`): tabella da 10 righe per pagina, filtro per nome e per etichette (tutte quelle scelte). `encounterList.ts` tiene la logica pura e i filtri, in memoria fino alla chiusura dell'app. Il menu "⋯" è quello delle card della Regia (`SceneMenu`).
- **Anteprima dell'ingresso** (`scenes/TransitionPreview`): è `ProgramScreen`, lo schermo dei giocatori, con uno `ShowState` finto che passa dal nero alla battaglia. Tempi, transizioni e "riduci movimento" sono quindi quelli veri; il suono no.
- **Versioni**: Dexie v9 e `LEAF_VERSION` 2. `upgradeEncounterParty` toglie il party e i suoi posti dai vecchi incontri, nella libreria e nei file v1, che si leggono ancora; un'app precedente rifiuta un file v2 dicendo che è più recente. Battaglia, show e protocollo non cambiano. L'esportazione di un'area non porta più le schede del party; il backup completo sì.

## Orologi (fase 43)

- **Modello** (`domain/clock.ts`): `Clock` ha nome, descrizione, da 2 a 24 successi, quelli raggiunti e `sceneId` (scena o incontro; `null` = campagna). Completato vuol dire `done = total`: non c'è un campo a parte. `splitPies` divide i successi in torte da 8 spicchi, mai da 1 (9 = 7 + 2).
- **Libreria** (`app/library/clocks.ts`, tabella `clocks`): `stepClock` è l'unico modo di cambiare i successi ed è una transazione; `editClock` cambia il resto e accorcia i successi se serve. Duplicare una scena copia i suoi orologi, eliminarla li elimina.
- **Fine della scena** (`app/show/clocks.ts`, `endClocksWithScenes`): quando un'altra scena prende il posto di quella in onda, o un incontro finisce, i suoi orologi si eliminano. Una battaglia sopra la scena, il ritorno alla scena durante la battaglia e la chiusura dell'app non contano: quest'ultima svuota gli store senza comandi, e `changes` non la vede.
- **In onda** (`ShowState.clocks`): `list` sono gli orologi che i giocatori possono vedere (campagna e ciò che è in onda), `window` la finestra aperta dal GM, `notices` gli avvisi. I completati non entrano in `list`, salvo quelli che si completano a finestra aperta: restano fino alla chiusura. La finestra si chiude al cambio di scena, all'inizio e alla fine della battaglia, e si alterna con quella di Studio.
- **Avvisi:** un orologio che cambia fuori dalla finestra ne crea uno. Un altro orologio aspetta il suo turno; lo stesso orologio aggiorna il suo, che riparte da capo. Li toglie il Master (`startClockTimer`: 4 secondi, 5,5 se si completa), e sotto lo schermo nero o un riposo il tempo non corre. Durante il riposo il GM non può agire sugli orologi.
- **Disegno** (`features/display/clock`): `ClockPies` anima da sé la differenza tra due valori. Morbida: `pieShape` e `PieFrame`, in SVG. Pixel: `pixelPie` mette la torta su una griglia di quadretti da 3px; `fineDrawing` è la torta morbida campionata, `boldDrawing` quella disegnata per la griglia, per lo Steampunk e per le torte piccole della plancia (sotto i 50px). `clockGrid` sceglie colonne e misure perché tutti gli orologi stiano nella finestra senza scorrere.
- **Animazioni** (`styles/clocks.css`): cambiano solo opacità e scala, mai un colore. Con "riduci movimento" restano ferme.
- **Suono:** `SoundSettings.system.clock`, suonato dal solo Display quando il completamento si vede (`clockSound.ts`).
- **Forma** (torta, spicchi staccati, corona con numero): è parte del tema (`Theme.clocks`), quindi unica per i due schermi, con il backup.
- **Plancia** (`master/clocks`): `ClockManager` è lo stesso nel popover di Regia e Battaglia (campagna e ciò che è in onda) e nella sezione Orologi (tutti). La sezione non ha una scorciatoia: le dieci cifre erano già assegnate (`NUMBERED_SECTIONS`).
- **Versioni**: Dexie v10. I file `.leaf` hanno `clocks`, facoltativo: `LEAF_VERSION` resta 2, e un'app precedente li ignora. Un'area porta gli orologi delle sue scene, il backup tutti. Show, tema e suoni bastano a sé stessi con i valori predefiniti.

Le sezioni sopra che parlano di preparazione, "Inizia battaglia", "Termina scena" e richiamo rapido descrivono le fasi in cui sono nate.

## Mappe del mondo (fase 44)

- **Modello** (`domain/worldMap.ts`): `WorldMap` ha nome e descrizione (solo per il GM), immagine con le sue misure, griglia, celle, colori, ciò che vedono i giocatori e audio. `cells` tiene solo le celle che non sono di difficoltà minima: 1–4 sono le altre difficoltà, 5 (`BLOCKED_CELL`) è una cella impraticabile. Le mappe non appartengono a un'area.
- **Griglia** (`domain/mapGrid.ts`): quadrati ed esagoni con punta o lato in alto. Ogni misura, spessore delle linee compreso, è in pixel dell'immagine: la griglia pesa uguale a ogni zoom e su ogni schermo. `cellsBetween` riempie i vuoti di un trascinamento veloce. La cella più piccola è quella che ne fa circa 5000 (`MAX_MAP_CELLS`): ogni messaggio porta lo stato intero.
- **Cambiare griglia** (`withGrid`): ogni cella nuova prende ciò che c'era sotto il suo centro. L'editor riparte sempre da com'era dopo l'ultima pennellata: provare altre misure e tornare indietro non perde nulla. Un'altra immagine scala la griglia in proporzione alla larghezza (`withPicture`).
- **Inquadratura** (`domain/mapView.ts`): `MapView` è zoom e punto centrale, da 0 a 1, quindi vale per ogni riquadro 16:9. Non si salva nella mappa.
- **In onda** (`ShowState.map`): la mappa sta sopra la scena, che resta `live` sotto di lei con testi ed effetti. `resolveMap` toglie ciò che i giocatori non devono avere: con la difficoltà spenta le celle non arrivano al Display. `GO_LIVE` ed `ENTER_BATTLE` la chiudono; non si apre durante una battaglia o un riposo (`app/show/worldMap.ts`). `useLiveMapRefresh` la tiene aggiornata con la libreria.
- **Testi** (`domain/mapText.ts`): stanno nella mappa, in pixel dell'immagine come la griglia, e `withPicture` scala anche loro. `features/display/map/MapTexts.tsx` li disegna in SVG; su una curva le righe stanno su archi con lo stesso centro. Il raggio viene da una larghezza stimata delle lettere, non misurata: così non dipende dal caricamento del font. Al Display arrivano solo quelli che i giocatori vedono.
- **Party** (`domain/worldParty.ts`): segnaposto e luogo sono una riga sola di `settings` (`party`), quindi non può stare su due mappe. Il luogo è un punto dell'immagine e la cella si ricava da `cellAt`: cambiando griglia resta dov'era. `deleteMap` lo toglie e `updateMap` lo sposta se cambia l'immagine, ognuno nella sua transazione. Nel backup viaggia con le impostazioni, e come loro si applica solo se il master lo chiede.
- **Segnaposto** (`effects/pixelfx/fx/markers`): cicli da 40×40 con un elenco loro (`markerLoader`), fuori dall'Effect Studio. `PartyOnCell` sta sopra il riquadro che si muove, con la stessa transizione, perché la sua grandezza non segue lo zoom in proporzione.
- **Audio**: se della mappa qualcosa parte da solo (`hasOwnSound`), il suo audio prende il posto di quello della scena e `map.under` ricorda ciò che suonava; altrimenti la scena continua. Alla chiusura `restoreAudio` lo rimette, aggiunte al volo comprese: una traccia in comune non si interrompe, le altre ripartono da capo. Il suono del video della scena tace (`hush`) senza staccarsi: un elemento si collega a Web Audio una volta sola.
- **Disegno** (`features/display/map`): `MapFrame` è lo stesso per Display, anteprime e mappe su cui lavora il GM. Un solo SVG con un tracciato per difficoltà e uno per le linee; le X (`MapCross`, una forma per stile e finitura) sono copie di un simbolo. Lo zoom muove il riquadro e non ridisegna niente.
- **Plancia** (`master/maps`): elenco ed editor, con salvataggio automatico; `updateMap` scrive solo i campi di chi lo chiama, così editor e Regia non si cancellano a vicenda. `MapPad` è la superficie su cui si sposta, si ingrandisce, si dipinge, si trascinano i testi e si sceglie la cella del party. L'anteprima flottante non c'è nell'editor, dove coprirebbe l'elenco delle difficoltà.
- **Regia** (`master/stage`): `MapColumn` sotto le aree, `MapPanel` al posto delle scene, "Espandi" con gli stessi comandi in un dialogo. `mapStage` tiene ciò che inquadra e vede il GM, e lo manda ai giocatori al massimo dieci volte al secondo; il Display raccorda il movimento. Con una mappa aperta Testi ed Effetti sono spenti.
- **Versioni**: Dexie v11, protocollo v11. I file `.leaf` hanno `maps`, facoltativo e solo nel backup: `LEAF_VERSION` resta 2. Allo show basta il valore predefinito, e così ai campi aggiunti alle mappe dopo la prima stesura.

## Viaggio del party (fase 45)

- **Stato** (`domain/travel.ts`, `ShowState.travel`): `LiveTravel` ha le celle del percorso (i loro centri, in pixel dell'immagine), il giorno, la fase e gli esiti. Fasi: `planning` (il GM sceglie le celle), `rolling` (i giocatori tirano per la cella in cui stanno per entrare), `outcome` (il party è arrivato e il GM racconta). Sta accanto a `map`, non dentro: se la mappa si chiude per una scena o un incontro, il viaggio è in pausa e resta. `shownTravel` dice se i giocatori lo stanno guardando. Si conserva ricaricando la pagina; un'app aperta da capo parte senza niente in onda, viaggio compreso.
- **Percorso**: `neighboursOf` dà le celle che condividono un lato, in ogni griglia. Nessun limite sulle celle impraticabili: non hanno un dado, e l'esito lo decide il GM.
- **Un giorno** (`app/show/travel.ts`): `tellTravel` segna l'esito, sposta il party anche nella libreria e manda nello stesso comando la nuova inquadratura, così camera e party partono insieme. `level` viaggia nello stato perché i giocatori devono sapere che dado tirare anche con la difficoltà nascosta.
- **Da solo**: `startTravelTimer` fa partire la musica quando il party arriva (`arrivesAt`) e prosegue 5 secondi dopo un esito "nessuno" (`goesOnAt`). Con lo schermo nero o durante un riposo aspetta. `keepTravel` segue le modifiche alla mappa: un'altra difficoltà cambia il dado, un'altra griglia chiude il viaggio.
- **Musiche**: `SoundSettings.travel`, una per la scoperta e una per il pericolo, come vittoria e sconfitta. `telling` ricorda cosa suonava: proseguendo torna, a meno che il GM non abbia scelto altro.
- **Disegno** (`features/display/map`): `useWalk` muove party e inquadratura lungo la linea di `routePoint`, un fotogramma alla volta. `TravelRoute` disegna i trattini, `TravelLayer` la finestra del tiro e i banner, dal lato dove il party non c'è.
- **Segnaposto**: Viandanti, Veliero e Aeronave. Gli ultimi due hanno un file `-going` per attraversare una cella, lungo quanto `WALK_SECONDS`, su un canvas più largo per la scia (`MARKER_WAY`); verso sinistra si specchiano. `banner`, `camp`, `crystal` e `lantern` restano nella cartella ma non si possono scegliere.
- **Versioni**: nessuna nuova. I campi nuovi di show, suoni e party hanno un valore predefinito.

## Nebbia di guerra (fase 46)

- **Modello** (`domain/fog.ts`): nella mappa stanno `showFog`, l'aspetto (`fog`), i segni del GM (`marks`: `open` sempre sgombra, `closed` sgombra solo vicino al party) e le celle dei viaggi (`visited`). `fog.clear`, la vista del party, è in **mezze celle**; `fade` e `halo` in celle. `withGrid` e `withPicture` portano segni e celle visitate come le difficoltà.
- **Celle visitate**: le scrivono solo i viaggi (`app/show/travel.ts`), anche a nebbia spenta. Spostare il party a mano non ne aggiunge.
- **In onda** (`resolveFog`): al Display arrivano le celle sgombre, quelle coperte e il luogo del party, anche se il suo segnaposto è nascosto. L'immagine gli arriva intera: la nebbia la copre, non la ritaglia.
- **Luce** (`features/display/map/fogLight.ts`): un'immagine piccola, bianca dove la mappa è sgombra senza il party e grigia nella penombra. Le celle si disegnano un po' più grandi, si sfocano e si tagliano a metà, così il bordo gira intorno al gruppo e non intorno a ogni cella; da lì `distances` misura la penombra.
- **Disegno** (`effects/fog`): uno shader WebGL, un programma per stile e finitura. Mette insieme la luce e la distanza dal party. Il motivo è misurato sulla mappa e mai sullo zoom, altrimenti scivolerebbe mentre la si ingrandisce; i quadretti pixel cambiano misura solo a scatti di zoom.
- **Strati** (`MapFrame`): immagine e testi, nebbia, poi difficoltà, griglia, percorso e party. Con la difficoltà in vista i testi salgono sopra i colori e sbiadiscono con la distanza (`FogMask`). Il GM vede la nebbia al 55%.
- **Mai scoperta** (`FogLayer`): a ogni fotogramma chiede alla pagina dov'è l'immagine, che scorre con una transizione CSS, e copre tutto il riquadro. Il primo disegno è nello stesso fotogramma in cui compare la mappa. Senza WebGL, o se la scheda grafica lo perde, al suo posto c'è una tinta piatta con gli stessi bordi.
- **Mentre il party cammina** è lui ad aprirla; le celle appena visitate entrano nella luce quando arriva.
- **Versioni**: nessuna nuova, come per il viaggio.

## Roadmap

| Fase | Contenuto                                                                                                                                                                        | Stato |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 0    | Impalcatura: Vite, TS strict, lint, CI, PWA, routing, i18n                                                                                                                       | ✅    |
| 1    | Dominio (combattenti, PV, Crisi, status visivi) + store + persistenza                                                                                                            |       |
| 2    | Display statico: sfondo, sprite, barre PV                                                                                                                                        |       |
| 3    | Master: roster, modifica PV/PM e status, controlli della finestra nemici (manuale/auto, secondi), rivelazione PV/PM, fine battaglia                                              | ✅    |
| 4    | Ponte BroadcastChannel: snapshot, riconnessione, presenza dello schermo, fase di preparazione                                                                                    | ✅    |
| 5    | Animazioni base: barre fluide, shake, testo dei danni, dissolvenze di inizio e fine battaglia                                                                                    | ✅    |
| 6    | Sequenza d'azione: avanzata, carica, effetti integrati o nessuno, impatto (stato visivo ritardato), ritorno; plancia master/detail con compositore per bersaglio e azione del GM | ✅    |
| 7    | Libreria asset (IndexedDB) e audio con crossfade; scelta di sprite, ritratti, sfondo di battaglia e **sfondo della schermata di attesa**                                         | ✅    |
| 8    | Fine della battaglia: esiti (vittoria, sconfitta, fuga, personalizzato) con banner e musica, scorciatoie, "Termina scena" separato                                               | ✅    |
| 9    | Nuovo nome **Fable Screen**, nomi di salvataggio in un solo modulo, migrazione automatica dei dati `fu-battle.*`                                                                 | ✅    |
| 10   | App desktop Electron (Windows installer e portable, Linux AppImage), display a schermo intero sul secondo monitor, aggiornamenti da GitHub Releases                              | ✅    |
| 11   | Modello Area → Scena (narrativa o battaglia), stato "in onda" del Master, protocollo di sincronizzazione v2                                                                      | ✅    |
| 12   | Display: scene narrative a tutto schermo, dissolvenza incrociata tra scene, schermo nero, ritorno dalla battaglia                                                                | ✅    |
| 13   | Regia (nuova home): aree e scene, anteprima, "Manda in onda", scorciatoie, trascinamento                                                                                         | ✅    |
| 14   | Audio di scena: fade in, fade out e dissolvenza incrociata configurabili, audio dei video                                                                                        | ✅    |
| 15   | Testi in sovrimpressione: stile, font inclusi e caricati, posizione libera, comparsa e scomparsa automatiche o manuali, testo rapido                                             | ✅    |
| 16   | Import/export di aree e backup completo                                                                                                                                          | ✅    |
| 18   | Basi per i nuovi sviluppi: regole del progetto (`CLAUDE.md`), skill, confini tra i livelli nel lint, CI sui branch `feat/**`, test veloci (`vmThreads`)                          | ✅    |
| 19   | Refactor: riferimenti ai file in un solo punto, libreria divisa per entità, hook dei file nel livello `app`, rimozione del codice morto                                          | ✅    |
| 20   | Incontri con una sezione propria e area facoltativa, richiamo rapido dalla Regia, scene senza area, duplicazione, dissolvenza unica, via la schermata di attesa                  | ✅    |
| 21   | Inquadratura dell'immagine con editor a tutta finestra, blocco titolo e sottotitolo con posizione, stile, ritardo e permanenza                                                   | ✅    |
| 22   | Più musiche per scena, suoni ambientali con copie e pause casuali, punti di loop, mixer a quattro canali                                                                         | ✅    |
| 23   | Effetti d'ambiente in pixel art su scene e incontri, WEBM propri, transizioni d'ingresso negli incontri                                                                          | ✅    |
| 24   | Traccia di intro degli incontri: campo vuoto e azioni bloccate finché suona, passaggio alla musica senza stacchi                                                                 | ✅    |
| 25   | Motore degli effetti: composizioni su timeline, elementi, abilità a più colpi risolte colpo per colpo                                                                            | ✅    |
| 26   | Effect Studio: libreria, timeline, anteprima con posizioni libere, 166 effetti in pixel art, palette e suoni                                                                     | ✅    |
| 27   | Effetti pronti per ogni tipo, proposte in base all'abilità, esportazione di un singolo effetto                                                                                   | ✅    |
| 28   | Licenza di Fabula Ultima: avvisi, link alla licenza, licenze dei componenti                                                                                                      | ✅    |
| 29   | Nuovo nome **Leaf Screen**, file `.leaf`, via il supporto ai nomi e ai file precedenti                                                                                           | ✅    |
| 30   | Font del manuale (Antonio e PT Sans Narrow nell'interfaccia), simboli di Fabula Ultima accanto ai termini di gioco, tipo delle abilità                                           | ✅    |
| 31   | Colori per ruolo e superfici condivise, senza cambi visibili: la base dei temi                                                                                                   | ✅    |
| 32   | Temi: sei tavolozze, plancia chiara o scura, blocco "Aspetto" nelle Impostazioni                                                                                                 | ✅    |
| 33   | Cinque stili (Classico, High, Techno e Natural Fantasy, Steampunk): angoli, cornici, motivi e font dei nomi                                                                      | ✅    |
| 34   | Finitura pixel per ogni stile: angoli a gradini, ombre nette, barre squadrate, Jersey 10, icone 12×12 e 10×10                                                                    | ✅    |
| 35   | Schede dei nemici con profilo e importazione da JSON, finestra di Studio a livelli, comandi per nemico in battaglia                                                              | ✅    |
| 36   | Tracker dell'iniziativa sullo schermo dei giocatori e in plancia, turni per rango, azioni comuni e salto del turno                                                               | ✅    |
| 37   | Incontri in onda come le scene: un solo "Manda in onda", banner a tempo e ritorno automatico, conferma se una scena interrompe la battaglia                                      | ✅    |
| 38   | Riposo del party in Regia: messaggio, oppure schermo al nero per la durata di una musica, con l'audio della scena che sfuma e torna                                              | ✅    |
| 39   | Esiti configurabili: testo, durata e musica di ognuno, in generale dalla pagina Incontri e nel singolo incontro                                                                  | ✅    |
| 40   | Fine automatica della battaglia con un lato tutto KO: attesa dopo l'animazione, conto in plancia, interruttori per vittoria e sconfitta                                          | ✅    |
| 41   | Disposizione del party una volta per tutti gli incontri, dalla pagina Party, e chi scende in campo di default                                                                    | ✅    |
| 42   | Incontri di soli nemici: chi scende in campo si sceglie a "Manda in onda"; tabella con filtri ed etichette, anteprima dell'ingresso                                              | ✅    |
| 43   | Orologi della campagna, delle scene e degli incontri: torte a spicchi per ogni stile, finestra e avvisi sullo schermo giocatori, gestione da Regia, Battaglia e sezione propria  | ✅    |
| 44   | Mappe del mondo sopra la scena: griglia, difficoltà dei Tiri di Viaggio dipinte sulle celle, testi, posizione del party, audio proprio, zoom della Regia che i giocatori seguono | ✅    |
| 45   | Viaggio del party: percorso sulla mappa, un Tiro di Viaggio al giorno con esito e musica, pausa e ripresa                                                                        | ✅    |
| 46   | Nebbia di guerra: cinque stili, distanza dal party, celle visitate e celle segnate a mano, penombra                                                                              | ✅    |
