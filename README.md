# Lliuraments

**Lliuraments** és una aplicació web d'un sol usuari per al docent: una graella on cada fila és un alumne i cada columna una pràctica de classe, i cada casella diu si el lliurament s'ha fet a temps, amb retard o si encara és pendent. No té login, ni comptes, ni base de dades, ni dependències externes: el servidor és un sol fitxer de Node.js i les dades són un JSON.

## Què s'hi pot fer

- Veure la graella completa: alumnes a les files, pràctiques a les columnes i el total de lliuraments de cada alumne a la dreta.
- Marcar un lliurament clicant una casella i indicant la data (ve amb la data d'avui posada). La casella queda bloquejada i mostra **Lliurat** o **Tard** segons la data de lliurament de la pràctica.
- Desmarcar un lliurament amb el botó **Desmarca**, després de confirmar-ho al diàleg.
- Afegir, editar i eliminar alumnes (nom i grup) i pràctiques (títol i data de lliurament). En eliminar-ne un, també s'esborren els lliuraments que en depenen, amb un avís previ.
- Veure, per a cada pràctica, el percentatge de lliuraments fets i quants dies queden fins a la data límit.
- Consultar-ho des del mòbil: en pantalles amples la capçalera i la columna del nom queden fixades mentre es desplaça la graella, i en pantalles estretes cada alumne es mostra com una targeta amb les seves pràctiques.

Els estats sempre s'escriuen **Lliurat**, **Tard** i **Pendent**, i les dates es mostren com a `DD/MM/YYYY`.

## Requisits

- **Node.js 18 o superior** (el projecte no té cap dependència: no cal executar `npm install`).

## Engegar l'aplicació

```sh
npm start
```

Això executa `node server.js` i serveix l'aplicació a `http://localhost:3000`. Obre aquesta adreça al navegador. Per fer servir un altre port:

```sh
PORT=8080 npm start
```

La primera vegada, si `data/lliuraments.json` no existeix, el servidor el crea buit. Per aturar l'aplicació, prem `Ctrl+C`.

## Executar les proves

```sh
npm test
```

Executa `node --test` amb les proves de `tests/`: la lògica pura de `webs/lliuraments.js` i l'API contra una còpia temporal de les dades en un port efímer. Les proves no modifiquen mai `data/lliuraments.json`.

## Estructura de carpetes

```
lliuraments/
├── server.js              # servidor HTTP i API JSON; només mòduls de Node
├── package.json           # "type": "module"; scripts start i test; cap dependència
├── opencode.json          # configuració d'OpenCode (agent per defecte, confirmació de git push)
├── AGENTS.md              # com funciona l'arnès d'agents i les regles del projecte
├── PLAN.md                # pla del producte, model de dades, API i ordre de les tasques
├── README.md              # aquest fitxer
├── .agents/               # agents, comandes i skills d'OpenCode (.opencode n'és un enllaç)
├── tasks/                 # una tasca per fitxer Markdown
├── webs/                  # tot el front end
│   ├── index.html         # la pàgina
│   ├── styles.css         # tots els estils
│   ├── main.js            # fetch, render i gestors d'esdeveniments
│   └── lliuraments.js     # lògica pura, compartida per la pàgina i el servidor
├── tests/
│   ├── lliuraments.test.mjs
│   └── api.test.mjs
└── data/
    └── lliuraments.json   # les dades del docent (es crea al primer arrencament)
```

`server.js` serveix `webs/` a `/` i l'API sota `/api`. La pàgina (`webs/main.js`) i el servidor importen les mateixes funcions pures de `webs/lliuraments.js`, de manera que les regles no es dupliquen.

## On es desen les dades

Tot viu en un sol fitxer, `data/lliuraments.json`, amb aquesta forma:

```json
{
  "practices": [{ "id": 1, "title": "Fitxers i directoris", "dueDate": "2026-11-13" }],
  "students":  [{ "id": 1, "name": "Aitana Ruiz", "group": "2SMIR" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-11-10" }]
}
```

- `id` és un enter que s'assigna com a `max(ids existents) + 1`.
- Les dates són `YYYY-MM-DD` (data local), tot i que la pàgina les mostra com a `DD/MM/YYYY`.
- Un lliurament s'identifica per la parella `(studentId, practiceId)`; si no hi és, la casella és pendent.
- L'estat (`done` / `late` / `pending`), els dies que queden i els totals es calculen sempre a partir d'aquestes dades; no s'hi desen.
- El servidor llegeix el fitxer a cada petició i el reescriu de manera atòmica (fitxer temporal i reanomenada), així que també el pots editar a mà amb l'aplicació aturada.

## API

Totes les rutes són sota `/api`, amb JSON d'entrada i de sortida, i `Cache-Control: no-store` a cada resposta.

| Mètode i ruta | Què fa |
|---|---|
| `GET /api/data` | Retorna la graella sencera: alumnes, pràctiques, lliuraments i totals calculats |
| `POST /api/students` | Afegeix un alumne |
| `PUT /api/students/:id` | Canvia el nom o el grup d'un alumne |
| `DELETE /api/students/:id` | Elimina l'alumne i tots els seus lliuraments |
| `POST /api/practices` | Afegeix una pràctica |
| `PUT /api/practices/:id` | Canvia el títol o la data de lliurament d'una pràctica |
| `DELETE /api/practices/:id` | Elimina la pràctica i tots els seus lliuraments |
| `PUT /api/deliveries` | Marca un lliurament: `{ "studentId", "practiceId", "date" }` |
| `DELETE /api/deliveries` | Desmarca un lliurament: `{ "studentId", "practiceId" }` |

Els errors tornen com a `{ "error": "…" }` amb un estat real: `400` si les dades no són vàlides, `404` si la ruta o l'`id` no existeixen, i `409` si es marca un lliurament que ja ho estava (una segona escriptura sobre una casella plena es rebutja; per canviar-la, primer s'ha de desmarcar). Les peticions de més de 100 kB es rebutgen i no se serveix mai cap fitxer fora de `webs/`.

## Avís

És una eina per a **un sol usuari**: no té autenticació, ni permisos, ni xifratge. Està pensada per executar-se a l'ordinador del docent, no per publicar-la a internet ni per exposar-la amb dades reals d'alumnes. El servidor escolta a totes les interfícies de xarxa del port, així que qualsevol dispositiu que hi pugui arribar pot veure i modificar les dades. Si necessites compartir-la, fes-ho només en una xarxa de confiança i amb dades fictícies.

Fes còpies de seguretat de `data/lliuraments.json`: és l'únic lloc on viuen les dades.

## Desenvolupament amb agents

El projecte es desenvolupa amb agents d'OpenCode. Les regles de com treballen (rols, permisos, flux de tasques, validació i convencions) són a `AGENTS.md`; el pla del producte i l'ordre de les tasques, a `PLAN.md` i `tasks/`.
