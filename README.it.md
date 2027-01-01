# Vault AirBridge

[English](README.md) · [Italiano](README.it.md)

Manda un file da un dispositivo all'altro con la luce: uno mostra una sequenza veloce di codici QR, l'altro li filma e ricostruisce
il file. Senza cavi, senza rete, senza account. Funziona nel browser ed è gratuito.

**App:** https://airbridge.vaultsemplice.com/

![Uno schermo con una griglia di codici e un telefono che la filma](public/img/bridge-light.webp)

![La ricezione: avanzamento, velocità e codici letti finora](docs/receive.webp)

## Download

- [Ultima versione](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-airbridge/releases/latest): uno zip del sito pronto da servire, con il suo SHA-256
- SHA-256 della 1.0.1: `1ac64d174af2f5bab142ba06db1eb1a056e42df024c1b7542788228a189063c7`
- [Analisi VirusTotal](https://www.virustotal.com/gui/file/1ac64d174af2f5bab142ba06db1eb1a056e42df024c1b7542788228a189063c7): nessuna segnalazione il 1º gennaio 2027
- [Guida con PDF, in cinque lingue](https://documentation.vaultsemplice.com/?guide=airbridge)

## Cosa fa

- File fino a 500 MB, più file insieme, oppure un testo
- **Trasmissione ottica parallela**: fino a 24 codici indipendenti uno accanto all'altro, da 5 a 60 schermate al secondo
- **Vault LightDelta**: se l'altro dispositivo ha già una versione precedente, viaggiano solo i pezzi che mancano
- Conto alla rovescia, pausa, schermo intero, prova di velocità fra i due dispositivi
- 128 pacchetti qualsiasi ricostruiscono un gruppo: i codici persi non devono tornare, e si può cominciare a filmare in qualsiasi momento
- Codice di ritorno con la lista delle parti mancanti; i trasferimenti grandi continuano dopo aver chiuso la pagina
- Password facoltativa: Argon2id e AES-256-GCM, compreso il nome del file
- CRC-32 su ogni codice e gruppo, SHA-256 del file intero, codice di sessione a sei cifre sui due dispositivi
- Video registrati al posto della fotocamera, modalità offline, inglese e italiano

## Velocità

| Velocità | Codici | Schermate al secondo | Dati mostrati |
|---|---|---|---|
| Prudente | 2 | 10 | 10 KB/s |
| Normale | 6 | 15 | 65 KB/s |
| Veloce | 8 | 20 | 154 KB/s |
| Massima | 18 | 30 | 518 KB/s |

Quello che arriva dipende dalla fotocamera e dal processore. Misure fatte finora, 1 KB = 1000 byte:

- Fotocamera simulata (prospettiva, sfocatura, rumore, otturatore a scorrimento, 1080p): la Massima dà 454–518 KB/s a 60 immagini al
  secondo e 346–386 a 30. Si ripete con `npm run camera 0/1 1080p/60`. Sono campioni brevi, che contano anche le schermate lette a metà agli estremi
- Applicazione vera in Chrome su un vecchio Mac (Intel i5, 8 GB) che legge un video generato: punta di 343 KB/s alla Massima, 128 alla Veloce
- **I telefoni veri non sono ancora stati misurati**

## Limiti

- È più lento di qualsiasi cavo o Wi-Fi
- Senza password, chi filma lo schermo può ricostruire il file
- La modalità a tre colori è sperimentale
- Lo schermo lampeggia: chi è sensibile alle luci lampeggianti non deve guardarlo
- Provato in Chrome su computer. Non ancora su telefoni veri, né in Firefox e Safari

## Provarlo in locale

```bash
npm run check   # esistono tutti i file caricati dalle pagine, nessun dato privato
npm test        # codici, ricostruzione, perdite, password, dati alterati, LightDelta, parti mancanti
npm run dev     # anteprima locale con wrangler (scaricato da npx)
```

Node.js 20 o successivo. Niente da compilare. La fotocamera funziona solo su `https://` o `localhost`. La struttura delle cartelle è
nel [README inglese](README.md#structure), il formato in [PROTOCOL.md](PROTOCOL.md) (in inglese).

## Licenza

Copyright 2027 Diego Lacarbonara. Il codice è pubblico ma non è open source: è distribuito con la [PolyForm Noncommercial License 1.0.0](LICENSE), come Vault Semplice, con [permessi aggiuntivi](PERMISSIONS.md). Il sito airbridge.vaultsemplice.com è gratuito per tutti, anche per lavoro, e i tuoi file sono tuoi. Chiunque può leggere e provare il codice. Per mettere il codice in un prodotto o servizio che fa guadagnare serve una [licenza commerciale](COMMERCIAL.md).

Fa parte dei progetti di [Vault Semplice](https://vaultsemplice.com/progetti).
