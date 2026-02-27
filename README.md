# Simple CRM

Jednoduchý CRM systém s čistým prehľadným UI, dostupný online po nasadení na server/VPS.

## Funkcie

- Správa zákazníkov (vytvorenie, editácia, zmazanie)
- Prehľadná tabuľka zákazníkov
- Export zákazníkov do CSV
- Import zákazníkov z CSV
- Dáta sa ukladajú do `data/customers.json` (zdieľané medzi zariadeniami cez jeden server)

## Spustenie

```bash
npm start
```

Potom otvorte `http://localhost:3000`.

## CSV formát (import)

Podporované stĺpce:

- `firstName`
- `lastName`
- `email`
- `phone`
- `company`
- `status`
- `notes`

