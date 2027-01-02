# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

I GM di Fabula Ultima e i loro gruppi di gioco. Nato per la campagna del suo autore, è destinato alla distribuzione pubblica, forse anche a pagamento.

- **GM:** conduce la sessione dalla plancia del Master, in tempo reale, mentre gioca. Fuori dal combattimento sceglie quale scena mostrare (luogo, immagine o video, musica, testi) e la manda in onda; in battaglia applica danni, cure, status e azioni in pochi secondi senza interrompere il ritmo al tavolo.
- **Giocatori:** guardano il secondo schermo. Non interagiscono con l'app.

## Product Purpose

**Leaf Screen** è lo schermo di gioco del GM. Fuori dal combattimento fa da regia: scene a tutto schermo (immagini, gif, video in loop) organizzate per area, con musica e suoni ambientali, effetti d'ambiente in pixel art (pioggia, nebbia, braci), dissolvenze incrociate tra una scena e l'altra, un blocco titolo e testi in sovrimpressione come il nome del luogo. In combattimento trasforma lo scontro di Fabula Ultima in una scena da JRPG: il GM tiene i conti sulla plancia, i giocatori vedono sprite, barre, numeri e sequenze d'azione animate, con effetti pronti o composti dal GM nell'Effect Studio. Il successo è un secondo schermo che accompagna tutta la sessione, e che resta veloce e affidabile da condurre per il GM.

## Positioning

Una regia per il tavolo da gioco: scene, musica, effetti e testi mandati in onda con un comando, più uno schermo di battaglia dedicato alle regole di Fabula Ultima (PV, PM, soglia di Crisi, i sei status). Plancia autorevole del GM e proiezione per i giocatori, con coreografia d'azione che ritarda lo stato visivo fino all'impatto.

## Operating Context

- Doppio schermo: plancia del Master (`#/master`) su un monitor, schermo giocatori (`#/display`) su un secondo, aperto dal Master con `window.open` e sincronizzato via BroadcastChannel.
- Due scenari da supportare entrambi:
  - **Tavolo dal vivo:** il Display su TV o proiettore, letto da giocatori seduti a distanza.
  - **Online:** la finestra Display condivisa in streaming (Discord, OBS) a giocatori remoti.
- Usato durante sessioni di gioco vere, con il GM che parla e decide mentre opera l'app.
- Offline-first: PWA nel browser, oppure app desktop Electron (Windows, Linux) con le stesse pagine e lo schermo giocatori a schermo intero sul secondo monitor. Nel browser serve Chromium (Chrome/Edge) per i `.webm` con canale alpha.
- Browser e app desktop hanno librerie separate: i dati si spostano con un backup `.leaf`.

## Capabilities and Constraints

- Regole tracciate: PV, PM, Crisi (`0 < PV ≤ floor(PV max / 2)`), KO. Status (Lento, Confuso, Debole, Scosso, Furente, Avvelenato) solo visivi. PI non gestiti.
- **Scene** (immagine, GIF o video) raccolte in **aree**, i luoghi della campagna; **incontri**, le battaglie preparate, con una sezione propria. L'area è facoltativa per entrambi. Un incontro va in onda come una scena, dalla Regia o dalla sezione Incontri, e a ogni avvio il GM conferma chi del party scende in campo. Gli incontri si ritrovano per nome e per etichette libere.
- Una scena ha inquadratura dell'immagine (posizione, zoom, rotazione, ribaltamenti), dissolvenza, effetti d'ambiente, blocco titolo e sottotitolo, testi liberi, musiche e suoni ambientali. Font inclusi o caricati. Fuori programma: testo rapido e schermo nero, con o senza musica.
- Fasi di battaglia: "Manda in onda" → Intro, solo se l'incontro ha una traccia di intro (campo vuoto, azioni bloccate finché suona) → In corso → Terminata (banner dell'esito, a tempo) → ritorno automatico alla scena di prima, o al nero. Una battaglia alla volta: un altro incontro aspetta la fine, una scena la interrompe solo dopo conferma.
- Informazioni sui nemici: nome, status, Crisi/KO sempre visibili; PV/PM solo se rivelati dal GM. Finestra nemici manuale o automatica.
- Schede dei nemici con profilo facoltativo (livello, rango, specie, caratteristiche, difese, affinità, iniziativa, cattivo e fasi, regole speciali, equipaggiamento, note): PV, PM, difese e iniziativa si calcolano da soli. In battaglia il GM ha la scheda intera nel Dettaglio. Si importano dai JSON delle creature, più file insieme.
- **Iniziativa**: scelto chi inizia, un tracker alterna i turni di party e nemici per round e mostra lo sprite di chi ha agito. Segue i turni per rango, i KO e i nuovi arrivi. Le azioni lo fanno avanzare, salvo che il GM non voglia; chi agisce fuori turno può farlo, ma il tracker resta fermo e la plancia avvisa. Azioni comuni per tutti (Guardia, Obiettivo, Studio, Equipaggiamento, Intralcio) e salto del turno.
- **Studio**: durante la battaglia il GM mostra ai giocatori la scheda di un nemico, a tre livelli (chi è; difese e affinità; attacchi e incantesimi), e la scorre per voci dalla plancia, senza dover vedere il loro schermo. Regole speciali e altre azioni restano al GM. Il livello raggiunto vale per tutte le copie, fino a fine incontro.
- Azioni coreografate (avanzata, carica, effetto, impatto, ritorno) con un effetto pronto, uno del GM, un disegno integrato oppure senza effetto grafico. Le abilità hanno un elemento o sono cure, e l'effetto adatto viene proposto per primo. Le abilità a più colpi si risolvono colpo per colpo, anche sullo stesso bersaglio. Ogni bersaglio ha il proprio esito (PV, PM, status aggiunti o tolti). Il GM può agire anche senza attore (trappole, pozioni, correzioni): banner e numeri, nessun movimento.
- **Effect Studio** (sezione Effetti): il GM compone un effetto su una timeline con pixel art (166 effetti dal catalogo), disegni, video, effetti di campo, movimenti e suoni, e lo prova sullo stesso stage della battaglia. 30 effetti pronti, almeno uno per tipo, da usare così o da personalizzare in una copia.
- **Orologi**: progressi da 2 a 24 successi, disegnati come torte da 8 spicchi al massimo, della campagna oppure di una scena o di un incontro (e allora si eliminano quando questi finiscono; si possono spostare in ogni momento). Il GM li gestisce per intero da Regia, Battaglia e sezione Orologi. I giocatori vedono la panoramica o il dettaglio di uno, il solo con la descrizione, quando il GM li mostra; se un orologio cambia a finestra chiusa compare un avviso, uno alla volta. I completati li vede solo il GM, che può riaprirli. Tre forme a scelta, uguali per tutti.
- **Mappe del mondo** per i viaggi: un'immagine, una griglia di quadrati o esagoni e la difficoltà di ogni cella (da d6 a d20, oppure impraticabile), dipinta trascinando. Il GM le apre dalla Regia sopra la scena, che resta sotto con testi ed effetti nascosti, e sceglie se mostrare griglia e difficoltà, con la legenda dei Tiri di Viaggio. I giocatori seguono la sua inquadratura, se vuole. Sulla mappa il GM scrive i nomi dei luoghi, che mostra uno per uno o tutti insieme, e segna dov'è il party: un segnaposto animato (viandanti, veliero o aeronave), su una mappa sola in tutto il mondo. Da lì parte il **viaggio**: il GM sceglie le celle da attraversare e ogni cella è un giorno con il suo Tiro di Viaggio. I giocatori vedono il percorso, il dado da tirare e com'è andata, il party che cammina. Una scena o un incontro mettono il viaggio in pausa. La **nebbia di guerra**, se il GM la accende, copre immagine e nomi lontano dal party: si apre mentre cammina e lascia sgombre le celle già attraversate. Il GM ne sceglie lo stile, quanto vede il party e quanto si infittisce, e segna a mano le celle sempre visibili e quelle che si scoprono solo da vicino. Il nome della mappa sta in alto. Una mappa può avere un audio suo; altrimenti continua quello della scena. Viaggiano nel backup, non con le aree.
- **Effetti d'ambiente** in loop su scene e incontri, inclusi o `.webm` del GM, mostrati, nascosti e aggiunti dal vivo; transizioni in pixel art all'ingresso di un incontro.
- Stato della sessione in `localStorage` versionato, libreria in IndexedDB. Nessun annulla (si può solo liberare l'ultimo turno del tracker): le operazioni distruttive chiedono conferma e ogni valore si corregge con un'azione del GM.
- Le schede di Party e Nemici restano modificabili in battaglia e aggiornano subito chi è in campo.
- Stage logico 16:9 a 1920×1080, scalato alla finestra.
- UI localizzata: italiano predefinito, inglese. Codice in inglese.
- Rispetto di "riduci movimento" del sistema operativo.
- Temi: cinque stili, in finitura morbida o pixel, e sei tavolozze per plancia e schermo giocatori, plancia scura, chiara o come il computer.
- Libreria asset nel browser (IndexedDB, offline): immagini, video e audio caricati dalle schede, dalle scene o dalle sezioni Audio e Video, riutilizzabili ovunque. Sfondi anche video in loop; video anche come effetti d'ambiente o come parti di un effetto dell'Effect Studio.
- Audio dallo schermo giocatori: più musiche per scena o incontro (una parte da sola, le altre si scelgono dal vivo), suoni ambientali in parallelo anche a intervalli casuali, punti di loop. Mixer con quattro volumi (principale, musica, ambientali, effetti sonori) e silenzia; dal vivo si accende, spegne e regola ciò che la scena ha. "Aggiungi al volo" porta su qualunque cosa sia in onda musica, suoni ed effetti della libreria, o file nuovi che ci entrano subito: finiscono al cambio di scena, salvo quelli che il GM tiene nella scena (mai negli incontri). Suoni per abilità, dentro gli effetti e di sistema (colpo, cura, KO, inizio battaglia, orologio completato).
- Fine della battaglia: il GM sceglie l'esito (vittoria, sconfitta, fuga o un testo suo) e il banner compare ai giocatori; resta per un tempo impostato (10 secondi all'inizio), poi si torna alla scena. Ogni esito ha testo e durata suoi, vittoria e sconfitta anche la musica: si impostano in generale dalla pagina Incontri e, dove serve, nel singolo incontro. Nel frattempo il GM può riprendere la battaglia o chiudere subito. Quando tutti i nemici, o tutto il party, sono KO la battaglia termina da sola: qualche secondo dopo la fine dell'animazione, con il conto in plancia e la possibilità di continuare a combattere. Si spegne per la vittoria e per la sconfitta, in generale, per incontro o per la battaglia in corso; allora resta la scorciatoia in un clic. Musica di vittoria e di sconfitta, in loop o una volta.
- File `.leaf` per esportare e importare aree, un singolo effetto o il backup completo. L'importazione aggiunge e non sovrascrive.
- Rimandato: esportare un singolo incontro; oggi viaggia con la sua area o nel backup completo.

## Brand Commitments

- "Compatible with Fabula Ultima": produzione indipendente, pubblicata secondo la [Fabula Ultima Third-Party Tabletop License 1.0](https://need.games/wp-content/uploads/2024/06/Fabula-Ultima-Third-Party-Tabletop-License-1.0.pdf). Richiede il manuale base e non è un gioco autonomo.
- Avvisi obbligatori (non affiliazione, manuale richiesto, contenuti generati con IA, link alla licenza) nell'app, nel README e ovunque l'app sia presentata o venduta.
- Nessun logo, illustrazione o grafica ufficiale di Fabula Ultima, tranne il logo "Powered by Fabula Ultima" nella pagina Informazioni, per permesso scritto di Need Games; e nessun riferimento a marchi di altri giochi o aziende. Il titolo non contiene "Fabula".
- Terminologia italiana del manuale per le statistiche e gli stati (PV, PM, Crisi, KO e i nomi degli status).

## Evidence on Hand

- Incontro dimostrativo che copre tutti gli stati visivi: `#/display?demo=1` (`src/features/display/demo/demoBattle.ts`). Scene, battaglia e schermo nero a rotazione: `#/display?demo=scene`.
- Nessun asset grafico definitivo: sprite, ritratti, sfondi, video e suoni li carica l'utente; finché mancano si vedono i placeholder. Gli effetti in pixel art inclusi vengono da PixelFx, con licenze e note in `src/effects/pixelfx/`. Non inventare arte ufficiale né asset di terze parti.
- Documentazione tecnica: `docs/ARCHITECTURE.md`.

## Product Principles

1. **Il ritmo del tavolo viene prima.** Ogni operazione del GM deve essere rapida, correggibile al volo e non deve costringere a fermare la scena.
2. **Il Master è la verità, il Display è spettacolo.** I giocatori vedono solo ciò che il GM ha deciso di mostrare; il Display non contiene logica di gioco.
3. **Leggibile a distanza e in streaming.** La scena deve funzionare su un televisore dall'altra parte del tavolo e su una finestra compressa in una videochiamata.
4. **Fedele alle regole, senza automatizzarle oltre il necessario.** Si tracciano i numeri; il giudizio resta al GM.

## Accessibility & Inclusion

Rispettare `prefers-reduced-motion` (già implementato: le sequenze vengono applicate subito, gli effetti d'ambiente restano fermi, le transizioni d'ingresso non ci sono e le dissolvenze durano al massimo 0,2 s).
