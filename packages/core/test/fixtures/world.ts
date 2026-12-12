/**
 * More synthetic statements: Nigerian and European layouts, several pages, amounts carried over
 * between pages. Every bank, person and number is made up. Rendered to real PDFs for the tests.
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';

/** [column, text]: text placed in a column, right-aligned if the column is. */
type Row = string[];

export interface WorldCase {
  id: string;
  title: string;
  currency: string;
  /** x position; `r` = right edge of a right-aligned column. */
  columns: ({ x: number } | { r: number })[];
  /** Lines above the table, as [x, text] pairs. Printed on every page unless `onlyFirst`. */
  top: [number, string][][];
  pages: Row[][];
  opening?: number;
  closing?: number;
  /** date, amount, part of the description */
  want: [string, number, string][];
}

const N = 'Sample statement. All names and numbers are fictional.';

export const world: WorldCase[] = [
  {
    id: 'ng-remarks-last',
    title: 'Nigeria: remarks after the balance, DD-Mon-YYYY, summary box on top',
    currency: 'NGN',
    columns: [{ x: 30 }, { x: 95 }, { x: 150 }, { r: 280 }, { r: 350 }, { r: 430 }, { x: 440 }],
    top: [
      [[30, 'PALMGROVE BANK PLC']],
      [[30, 'CUSTOMER STATEMENT'], [300, 'Currency: Naira']],
      [[30, 'Period: 01-Jan-2026 to 31-Jan-2026']],
      [[30, 'Opening Balance'], [150, '150,000.00'], [300, 'Closing Balance'], [430, '391,296.25']],
      [[30, 'Total Debit'], [150, '208,703.75'], [300, 'Total Credit'], [430, '450,000.00']],
    ],
    pages: [
      [
        ['Trans. Date', 'Reference', 'Value. Date', 'Debits', 'Credits', 'Balance', 'Remarks'],
        ['02-Jan-2026', '0041', '02-Jan-2026', '25,000.00', '', '125,000.00', 'NIP TRANSFER TO ADA OKORO'],
        ['05-Jan-2026', '0042', '05-Jan-2026', '53.75', '', '124,946.25', 'NIP CHARGE + VAT'],
        ['12-Jan-2026', '0043', '13-Jan-2026', '', '450,000.00', '574,946.25', 'SALARY JAN LAGOON FOODS LTD'],
        ['19-Jan-2026', '0044', '19-Jan-2026', '3,650.00', '-', '571,296.25', 'POS PURCHASE SHOPRITE IKEJA'],
        ['28-Jan-2026', '0045', '28-Jan-2026', '180,000.00', '', '391,296.25', 'RENT PART PAYMENT'],
      ],
    ],
    opening: 150000,
    closing: 391296.25,
    want: [
      ['2026-01-02', -25000, 'NIP TRANSFER TO ADA OKORO'],
      ['2026-01-05', -53.75, 'NIP CHARGE + VAT'],
      ['2026-01-12', 450000, 'SALARY JAN'],
      ['2026-01-19', -3650, 'POS PURCHASE'],
      ['2026-01-28', -180000, 'RENT'],
    ],
  },
  {
    id: 'ng-zero-filled',
    title: 'Nigeria: 0.00 in the unused column, DD/MM/YYYY, balances on both pages',
    currency: 'NGN',
    columns: [{ x: 30 }, { x: 95 }, { x: 160 }, { r: 400 }, { r: 470 }, { r: 560 }],
    top: [[[30, 'CONFLUENCE BANK PLC']], [[30, 'Statement of Account (NGN)']]],
    pages: [
      [
        ['Date Posted', 'Value Date', 'Description', 'Debit', 'Credit', 'Balance'],
        ['', '', 'Opening Balance', '0.00', '0.00', '20,500.50'],
        ['03/02/2026', '03/02/2026', 'AIRTIME VTU 08000000000', '1,000.00', '0.00', '19,500.50'],
        ['04/02/2026', '04/02/2026', 'TRF FROM CHIDI N', '0.00', '75,000.00', '94,500.50'],
        ['', '', '/REF 99120031 INV 22', '', '', ''],
      ],
      [
        ['Date Posted', 'Value Date', 'Description', 'Debit', 'Credit', 'Balance'],
        ['06/02/2026', '06/02/2026', 'SMS ALERT CHARGE', '44.00', '0.00', '94,456.50'],
        ['11/02/2026', '11/02/2026', 'ELECTRICITY TOKEN', '15,000.00', '0.00', '79,456.50'],
        ['', '', 'Closing Balance', '16,044.00', '75,000.00', '79,456.50'],
      ],
    ],
    opening: 20500.5,
    closing: 79456.5,
    want: [
      ['2026-02-03', -1000, 'AIRTIME'],
      ['2026-02-04', 75000, 'TRF FROM CHIDI N /REF 99120031'],
      ['2026-02-06', -44, 'SMS ALERT'],
      ['2026-02-11', -15000, 'ELECTRICITY'],
    ],
  },
  {
    id: 'fr-debit-credit',
    title: 'France: DD.MM dates, 1 234,56, no running balance, page totals carried over',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 75 }, { x: 330 }, { r: 470 }, { r: 560 }],
    top: [[[30, 'Banque des Coteaux']], [[30, 'RELEVE DE COMPTE en EUR']], [[30, 'du 31/12/2025 au 31/01/2026']]],
    pages: [
      [
        ['Date', 'Libellé des opérations', 'Valeur', 'Débit', 'Crédit'],
        ['', 'SOLDE PRECEDENT AU 31/12/2025', '', '', '1 204,18'],
        ['02.01', 'PRLV SEPA ENERGIE VERTE', '02.01', '61,40', ''],
        ['05.01', 'VIREMENT SALAIRE ATELIER MARTIN', '05.01', '', '2 310,00'],
        ['', 'REF 2026-01', '', '', ''],
        ['', 'A REPORTER', '', '61,40', '2 310,00'],
      ],
      [
        ['Date', 'Libellé des opérations', 'Valeur', 'Débit', 'Crédit'],
        ['', 'REPORT', '', '61,40', '2 310,00'],
        ['09.01', 'CB BOULANGERIE DU PORT', '09.01', '7,85', ''],
        ['15.01', 'LOYER JANVIER', '15.01', '820,00', ''],
        ['', 'TOTAL DES OPERATIONS', '', '889,25', '2 310,00'],
        ['', 'NOUVEAU SOLDE AU 31/01/2026', '', '', '2 624,93'],
      ],
    ],
    opening: 1204.18,
    closing: 2624.93,
    want: [
      ['2026-01-02', -61.4, 'ENERGIE VERTE'],
      ['2026-01-05', 2310, 'SALAIRE'],
      ['2026-01-09', -7.85, 'BOULANGERIE'],
      ['2026-01-15', -820, 'LOYER'],
    ],
  },
  {
    id: 'de-soll-haben',
    title: 'Germany: S/H after the amount, Übertrag between pages',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 90 }, { x: 150 }, { r: 560 }],
    top: [[[30, 'Volksbank Musterstadt eG (Muster)']], [[30, 'Kontoauszug 1/2026  EUR-Konto']]],
    pages: [
      [
        ['Bu-Tag', 'Wert', 'Vorgang', 'Betrag'],
        ['', '', 'Alter Kontostand vom 31.12.2025', '980,10 H'],
        ['02.01.2026', '02.01.2026', 'Basislastschrift Stadtwerke', '75,00 S'],
        ['07.01.2026', '07.01.2026', 'Gutschrift Beispiel GmbH', '1.500,00 H'],
        ['', '', 'Übertrag auf Blatt 2', '2.405,10 H'],
      ],
      [
        ['Bu-Tag', 'Wert', 'Vorgang', 'Betrag'],
        ['', '', 'Übertrag von Blatt 1', '2.405,10 H'],
        ['16.01.2026', '16.01.2026', 'Kartenzahlung Baumarkt', '214,99 S'],
        ['', '', 'Neuer Kontostand vom 31.01.2026', '2.190,11 H'],
      ],
    ],
    opening: 980.1,
    closing: 2190.11,
    want: [
      ['2026-01-02', -75, 'Stadtwerke'],
      ['2026-01-07', 1500, 'Beispiel GmbH'],
      ['2026-01-16', -214.99, 'Baumarkt'],
    ],
  },
  {
    id: 'de-betrag-in-eur',
    title: 'Germany: "Betrag in EUR" is a currency, not money in',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 110 }, { r: 560 }],
    top: [[[30, 'Musterbank Girokonto']]],
    pages: [
      [
        ['Datum', 'Verwendungszweck', 'Betrag in EUR'],
        ['05.01.2026', 'Miete Januar', '-640,00'],
        ['06.01.2026', 'Kreditkarte Abrechnung', '-85,10'],
        ['15.01.2026', 'Gehalt', '2.100,00'],
        ['', 'Anfangssaldo', '500,00'],
        ['', 'Endsaldo', '1.874,90'],
      ],
    ],
    opening: 500,
    closing: 1874.9,
    want: [
      ['2026-01-05', -640, 'Miete'],
      ['2026-01-06', -85.1, 'Kreditkarte'],
      ['2026-01-15', 2100, 'Gehalt'],
    ],
  },
  {
    id: 'it-dare-avere',
    title: 'Italy: Dare / Avere columns',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 90 }, { r: 250 }, { r: 330 }, { x: 345 }],
    top: [[[30, 'Banca del Lago']], [[30, 'Estratto conto in EUR']]],
    pages: [
      [
        ['Data', 'Valuta', 'Dare', 'Avere', 'Descrizione'],
        ['31/12/2025', '', '', '2.050,00', 'Saldo iniziale'],
        ['03/01/2026', '03/01/2026', '120,50', '', 'Pagamento POS Supermercato'],
        ['10/01/2026', '10/01/2026', '', '1.780,00', 'Stipendio gennaio'],
        ['14/01/2026', '14/01/2026', '650,00', '', 'Bonifico affitto'],
        ['31/01/2026', '', '', '3.059,50', 'Saldo finale'],
      ],
    ],
    opening: 2050,
    closing: 3059.5,
    want: [
      ['2026-01-03', -120.5, 'Supermercato'],
      ['2026-01-10', 1780, 'Stipendio'],
      ['2026-01-14', -650, 'affitto'],
    ],
  },
  {
    id: 'es-importe-saldo',
    title: 'Spain: newest first, trailing EUR',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 95 }, { x: 160 }, { r: 470 }, { r: 560 }],
    top: [[[30, 'Caja del Mar Azul']], [[30, 'Movimientos de la cuenta']]],
    pages: [
      [
        ['F. Operación', 'F. Valor', 'Concepto', 'Importe', 'Saldo'],
        ['28/01/2026', '28/01/2026', 'Recibo luz', '-58,20 EUR', '1.932,30 EUR'],
        ['15/01/2026', '15/01/2026', 'Nómina enero', '1.450,00 EUR', '1.990,50 EUR'],
        ['04/01/2026', '04/01/2026', 'Compra tarjeta Mercado', '-34,50 EUR', '540,50 EUR'],
      ],
    ],
    want: [
      ['2026-01-04', -34.5, 'Mercado'],
      ['2026-01-15', 1450, 'enero'],
      ['2026-01-28', -58.2, 'luz'],
    ],
  },
  {
    id: 'nl-af-bij',
    title: 'Netherlands: Af / Bij columns',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 95 }, { r: 440 }, { r: 510 }],
    top: [[[30, 'Polderbank N.V.']], [[30, 'Rekeningafschrift EUR']], [[30, 'Vorig saldo'], [200, '312,00 +']], [[30, 'Nieuw saldo'], [200, '1.487,25 +']]],
    pages: [
      [
        ['Datum', 'Omschrijving', 'Bedrag af', 'Bedrag bij'],
        ['05-01-2026', 'Albert Voorbeeld supermarkt', '24,75', ''],
        ['23-01-2026', 'Salaris januari', '', '1.900,00'],
        ['26-01-2026', 'Huur', '700,00', ''],
      ],
    ],
    opening: 312,
    closing: 1487.25,
    want: [
      ['2026-01-05', -24.75, 'supermarkt'],
      ['2026-01-23', 1900, 'Salaris'],
      ['2026-01-26', -700, 'Huur'],
    ],
  },
  {
    id: 'ie-carried-forward',
    title: 'Ireland: date printed once per day, balance once per day, carried forward',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 95 }, { r: 400 }, { r: 480 }, { r: 560 }],
    top: [[[30, 'Claddagh Bank']], [[30, 'Current account  EUR']]],
    pages: [
      [
        ['Date', 'Details', 'Payments - out', 'Payments - in', 'Balance'],
        ['31 Dec 2025', 'BALANCE FORWARD', '', '', '640.00'],
        ['02 Jan 2026', 'POS CENTRA', '4.60', '', ''],
        ['', 'POS LUAS', '20.00', '', '615.40'],
        ['09 Jan 2026', 'CREDIT TRANSFER MURPHY', '', '300.00', '915.40'],
        ['', 'SUBTOTAL:', '', '', '915.40'],
      ],
      [
        ['Date', 'Details', 'Payments - out', 'Payments - in', 'Balance'],
        ['09 Jan 2026', 'BALANCE FORWARD', '', '', '915.40'],
        ['12 Jan 2026', 'D/D BROADBAND', '45.00', '', '870.40'],
      ],
    ],
    opening: 640,
    want: [
      ['2026-01-02', -4.6, 'CENTRA'],
      ['2026-01-02', -20, 'LUAS'],
      ['2026-01-09', 300, 'MURPHY'],
      ['2026-01-12', -45, 'BROADBAND'],
    ],
  },
];

export async function renderWorldPdf(c: WorldCase): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = 8.5;
  for (const rows of c.pages) {
    const page = pdf.addPage([595, 842]);
    let y = 800;
    const put = (text: string, x: number) => page.drawText(text, { x, y, size, font });
    for (const line of c.top) {
      for (const [x, text] of line) put(text, x);
      y -= 14;
    }
    y -= 10;
    for (const row of rows) {
      row.forEach((text, i) => {
        const col = c.columns[i]!;
        if (text) put(text, 'r' in col ? col.r - font.widthOfTextAtSize(text, size) : col.x);
      });
      y -= 13;
    }
    y = 30;
    put(N, 30);
  }
  return pdf.save();
}
