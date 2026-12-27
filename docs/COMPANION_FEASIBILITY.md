# Companion app: studio di fattibilità

24 dicembre 2026. Prototipi nel branch `spike/companion`, da non unire mai a `main`.

> Scritto prima delle fasi 28–34. Le "fasi 28–30" di questo studio sono una proposta e **non** quelle della roadmap in `ARCHITECTURE.md`: chi le riprende dia loro numeri nuovi. Lo spike è stato poi riportato sulla 0.2.0 (Leaf Screen).

## Esito

**Si può fare con l'architettura attuale.** In un prototipo, un browser in formato telefono è entrato nella stanza, ha scelto un personaggio, ha tirato, ha speso un Punto Fabula e ha inviato l'azione. Il GM l'ha approvata e il Display l'ha recitata. Il Master resta l'unica fonte di verità.

**Raccomandazione:**

1. Iniziare dalle fasi 28 (scheda) e 29 (tiri): servono in ogni caso e sono utili anche senza telefoni.
2. Iniziare la fase 30 (stanza) solo dopo la [prova con telefoni veri](#prova-con-i-telefoni). È l'unico punto che può ancora cambiare il progetto.

## Risultati dei prototipi

| Criterio                                       | Esito                                                                    | Misura                            |
| ---------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| Proposta in plancia entro 200 ms               | Riuscito sullo stesso PC, **non provato in Wi-Fi**                       | 1 ms                              |
| Rientro entro 3 s con lo stesso personaggio    | Riuscito ricaricando il Master, **non provato con il telefono bloccato** | circa 0,2 s                       |
| Avvio senza configurare il router              | **Non provato** (firewall di Windows, Wi-Fi ospiti)                      |                                   |
| App portable e installata                      | Il pacchetto contiene tutto; **avvio non provato**                       |                                   |
| Ritratto sul telefono                          | Consegna dal server provata; **percorso completo non provato**           |                                   |
| Approvazione in due clic al massimo            | Riuscito                                                                 | 1 clic se il tiro va bene così    |
| Resistenza senza conti a mano                  | Riuscito                                                                 | una scelta dal menu del bersaglio |
| La bozza del GM non si perde                   | Riuscito                                                                 |                                   |
| Nessuna informazione persa nella scheda        | Riuscito su tre personaggi inventati, **non provato su personaggi veri** |                                   |
| 80% delle abilità attive senza scrivere numeri | **Non provato**: servono personaggi veri                                 |                                   |

Hanno un test automatico anche: colpo mancato, critico e fallimento critico, più bersagli, abilità a più colpi, PM finiti o bersaglio uscito prima dell'approvazione, richiesta inviata due volte, Master ricaricato con proposte in coda. Con lo spike la suite completa conta 620 test, tutti verdi.

## Cosa hanno insegnato

- **La coda delle proposte deve essere separata dal compositore.** Il piano prevedeva di precompilarlo. Una scheda propria per ogni proposta (mancato, valore, affinità per bersaglio) è più rapida e non tocca ciò che il GM sta scrivendo.
- **Il dominio non sa dire "nessun cambiamento".** Servono due esiti nuovi per bersaglio: _mancato_, che i giocatori leggono sul Display, e _raccontato_, per le abilità che non cambiano numeri né status. Senza il secondo, un incantesimo di utilità non si può approvare.
- **La proiezione per il Display non basta.** Durante la battaglia contiene PV e PM dei nemici non rivelati, nascosti solo dall'interfaccia. Al telefono non devono arrivare.
- **Un tiro alla volta per personaggio.** Altrimenti un giocatore può tirare più volte e inviare il migliore. Anche il tiro non ancora inviato si vede in plancia.
- **Il telefono non è un contesto sicuro.** Su HTTP mancano `crypto.randomUUID`, service worker e Wake Lock ([MDN](https://developer.mozilla.org/docs/Web/Security/Secure_Contexts/features_restricted_to_secure_contexts)). La prima versione è un sito, non una PWA, e lo schermo del telefono può spegnersi.
- **Build da `c:` minuscolo.** Con due ingressi Vite, su Windows React finiva due volte nel pacchetto e l'app restava bianca. Si risolve normalizzando la cartella in `vite.config.ts`.

## Architettura proposta

```
Telefono ──HTTP/WebSocket──> Electron (processo principale) ──IPC──> Master ──BroadcastChannel──> Display
           intenzioni         solo tramite, nessuna regola            tira, propone, applica
```

- **Server** (`electron/companionServer.ts`): attivo solo a stanza aperta. Serve la pagina dei telefoni e i ritratti ridotti e inoltra i messaggi senza leggerli. Unica dipendenza nuova del processo principale: `ws`.
- **Stanza** (livello `app`): chi gioca chi, coda delle proposte, risposta del GM. Salvata, quindi sopravvive a una ricarica.
- **Trasporto**: indirizzato, a differenza di `SyncTransport`. Ogni giocatore riceve solo la propria scheda. Il futuro servizio online prende il posto del server Electron dietro la stessa interfaccia.
- **Pagina** (`src/features/companion`): ingresso Vite separato, circa 500 KB al primo caricamento, con un confine Oxlint verso Master, Display e database.

### Protocollo

Separato da quello del Display, con versione propria e schemi Zod da entrambi i lati.

| Direzione         | Messaggi                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Telefono → Master | `HELLO` (token), `CLAIM`, `RELEASE`, `INTENT` (abilità e bersagli), `TRAIT`, `BOND`, `SUBMIT`, `PING` |
| Master → telefono | `VIEW` (sempre la vista completa, come `STATE`), `NOTICE` (motivo di un rifiuto), `PONG`              |

Vita di una proposta: `rolled` (il giocatore può spendere Punti Fabula) → `pending` (decide il GM) → `approved` o `rejected`. Senza prova passa subito a `pending`. All'approvazione PM e bersagli vengono ricontrollati.

### Sicurezza

- Codice stanza casuale di 10 caratteri nel QR, richiesto per collegarsi e per i ritratti.
- Accettati solo indirizzi IP come host e la pagina stessa come origine; messaggi fino a 8 KB, 30 al secondo, 16 telefoni.
- Le note del GM non lasciano mai il Master.
- **Limite accettato:** in HTTP il traffico non è cifrato. Chi è sulla stessa rete può leggerlo e ricavarne il codice. Va bene per una rete di casa, non per un locale pubblico.

## Scheda del personaggio

`Unit` riceve un blocco `character`, nullo per nemici e schede vecchie; `Ability` riceve `rules`, nullo quando i numeri li scrive il GM come oggi.

| Tema                        | Decisione proposta                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PV e PM massimi             | Scritti a mano, con il valore calcolato come suggerimento: Atlanti e regole della casa lo cambiano                                                                  |
| Attacchi                    | Abilità normali, create dall'arma equipaggiata con un comando                                                                                                       |
| PI e Punti Fabula           | Sempre sulla scheda, non nello stato di battaglia: il Display non li mostra. Si spendono in una transazione, i Punti Fabula all'invocazione e i PI all'approvazione |
| Atlanti e regole della casa | Sezioni libere (titolo, testo, contatore), senza un modello per ogni regola                                                                                         |
| Status                      | Riducono di una taglia i dadi degli attributi colpiti, fino al d6                                                                                                   |

Migrazioni da scrivere: Dexie v8 e `.fable` v5, con test dal formato vecchio. Va gestito anche l'editor aperto mentre un giocatore spende punti: il suo salvataggio automatico non deve rimettere il valore di prima.

### Import da Fultimator

Fattibile, licenza MIT. I tipi TypeScript pubblicati **non** corrispondono ai dati che l'app salva; il prototipo si basa sul codice che crea i personaggi. Armi in uso e incantesimi comuni diventano abilità pronte. Le classi con una struttura propria, più di dieci tra cui quelle degli Atlanti, e i campi sconosciuti diventano sezioni di testo. Il danno si ricava dalla descrizione quando segue lo schema "TM + 15" ("HR + 15" in inglese).

### Regole da confermare sul manuale

- Fallimento critico con doppio 1, che non si può ritirare; critico con due dadi uguali da 6 in su.
- Un Tratto ritira uno o due dadi e si può invocare più volte; un Legame somma la sua forza una volta per prova.
- Status e attributi: Lento DES, Confuso INT, Debole VIG, Scosso VOL, Furente DES e INT, Avvelenato VIG e VOL.
- Costo in PM moltiplicato per i bersagli negli incantesimi che ne ammettono più di uno.
- Un solo tiro per le abilità a più colpi, e chi assegna il Punto Fabula del fallimento critico.

## Gioco da remoto (fase 34)

| Servizio                       | A favore                                                                                                                                                                                              | Contro                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Cloudflare Durable Objects** | Una stanza corrisponde a un oggetto. [Piano gratuito](https://developers.cloudflare.com/durable-objects/platform/pricing/) da 100.000 richieste al giorno, con 20 messaggi in arrivo contati come una | Codice da pubblicare e mantenere                                                                               |
| Supabase Realtime              | Nessun server da scrivere, [200 connessioni gratuite](https://supabase.com/docs/guides/realtime/limits)                                                                                               | [Progetto sospeso](https://supabase.com/pricing) dopo una settimana senza uso: inadatto a chi gioca ogni tanto |
| WebRTC diretto                 | Il traffico non passa da un server                                                                                                                                                                    | Serve comunque un server per iniziare, e un relay per una parte delle reti, soprattutto mobili                 |

**Raccomandazione:** Cloudflare. Per un tavolo il costo atteso è zero; le quote vanno ricontrollate quando inizia la fase. La stessa fase porta HTTPS, quindi PWA installabile e schermo sempre acceso, e il supporto al Master nel browser.

## Licenza di Fabula Ultima

La [Third-Party Tabletop License 1.0](https://need.games/wp-content/uploads/2024/06/Fabula-Ultima-Third-Party-Tabletop-License-1.0.pdf) nomina i generatori di personaggi e consente di riportare regole e testi di classi e abilità. Chiede un avviso di non affiliazione, un collegamento alla licenza e di segnalare i contenuti generati con l'IA; vieta "Fabula" nel titolo ed esclude i videogiochi. Non è chiaro se Fable Screen rientri tra le opere ammesse: prima di distribuire testi del manuale conviene chiedere a Need Games. Questa lettura non è un parere legale.

**Raccomandazione:** nessun catalogo di classi incluso. I testi li scrive o li importa il GM, nella sua libreria.

## Rischi

| Rischio                                              | Peso  | Risposta                                                                                |
| ---------------------------------------------------- | ----- | --------------------------------------------------------------------------------------- |
| Firewall di Windows o rete che isola i telefoni      | Alto  | Prova con i telefoni prima della fase 30; guida in app; hotspot del PC come alternativa |
| Editor della scheda lungo da compilare               | Alto  | Import presto, sezioni libere, nessun campo obbligatorio oltre a quelli di oggi         |
| Troppe richieste rallentano il GM                    | Medio | Approvazione in un clic, rifiuto rapido, un tiro alla volta per giocatore               |
| La coda copre la plancia                             | Medio | Va progettata: nel prototipo copre l'anteprima flottante                                |
| L'indirizzo del PC cambia tra una sessione e l'altra | Basso | Nuovo QR, e il GM libera il personaggio                                                 |

## Fasi

| Fase | Contenuto                                                            | Dimensione | Dipende da               |
| ---- | -------------------------------------------------------------------- | ---------- | ------------------------ |
| 28   | Scheda completa: dati, migrazioni, editor                            | Grande     |                          |
| 29   | Tiri, colpo mancato, affinità, utilizzabili dal GM                   | Media      | 28                       |
| 30   | Stanza locale: server, QR, scelta del personaggio, scheda in lettura | Media      | 28, prova con i telefoni |
| 31   | Azioni dal telefono: proposte, Punti Fabula, approvazione            | Grande     | 29, 30                   |
| 32   | Prove fuori dal combattimento, anche sullo schermo                   | Piccola    | 31                       |
| 33   | Import da Fultimator                                                 | Piccola    | 28                       |
| 34   | Servizio online: remoto, Master nel browser, PWA                     | Grande     | 31                       |

La 33 si può anticipare subito dopo la 28: evita di ricopiare i personaggi a mano. Se la prova con i telefoni fallisce, la 34 prende il posto della 30.

## Documenti da aggiornare

- `PRODUCT.md`: i giocatori ora interagiscono; PI gestiti per il party; gli status cambiano i tiri. Il principio "senza automatizzarle oltre il necessario" resta, perché l'ultima parola è del GM.
- `ARCHITECTURE.md`: perimetro (PI, status), livello `features/companion`, stanza e protocollo. La sezione sul trasporto suggerisce che basti sostituire `SyncTransport`: per i telefoni non è così.

## Prova con i telefoni

Lo spike usa nome e libreria propri ("Fable Screen Spike") e non tocca i dati dell'app vera.

1. `git switch spike/companion`, `npm install`, `npm run spike:companion`.
2. In plancia: **Telefoni** → **Aggiungi personaggi di prova** (o importa un file di Fultimator) → **Apri la stanza**. Se Windows chiede il permesso, annotare cosa mostra e consentire solo le reti private.
3. Assegnare un ritratto a un personaggio, inquadrare il QR con un iPhone e un Android e scegliere due personaggi diversi.
4. In Battaglia schierare party e nemici e iniziare lo scontro, poi tirare, invocare un Legame e inviare.
5. Bloccare il telefono per un minuto e sbloccarlo. In alto si leggono i tempi di andata e ritorno e di rientro.
6. Ripetere con la versione portable: `npm run electron:build:win`, file in `release/`.

| Prova                                           | iPhone | Android |
| ----------------------------------------------- | ------ | ------- |
| Entra dal QR                                    |        |         |
| Andata e ritorno (ms)                           |        |         |
| Rientro dopo il blocco (ms), stesso personaggio |        |         |
| Ritratto visibile                               |        |         |
| Wi-Fi ospiti                                    |        |         |
| Versione portable                               |        |         |

La prova automatica si ripete con `node scripts/spike-companion-e2e.mjs`, dopo `npx vite build --mode electron && npm run electron:compile`.
