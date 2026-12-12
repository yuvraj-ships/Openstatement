/**
 * Synthetic credit card statements. Every bank, shop and number is made up.
 *
 * Cards are the mirror image of bank accounts: a plain amount is a purchase and a positive balance is
 * money you owe. How payments are marked differs per country, so each case covers one style.
 * In `opening` and `closing`, negative means owed.
 */
import type { WorldCase } from './world.js';

export const cards: WorldCase[] = [
  {
    id: 'card-us-sections',
    title: 'US: MM/DD dates across New Year, "-" for payments, summary box beside the credit limit',
    currency: 'USD',
    columns: [{ x: 30 }, { x: 90 }, { r: 560 }],
    top: [
      [[30, 'HARBOR POINT CARD SERVICES']],
      [[30, 'Opening/Closing Date'], [200, '12/29/25 - 01/28/26']],
      [[30, 'Previous Balance'], [200, '$450.00'], [300, 'Credit Limit'], [480, '$8,000.00']],
      [[30, 'Payment, Credits'], [200, '-$475.50'], [300, 'Available Credit'], [480, '$7,735.00']],
      [[30, 'Purchases'], [200, '+$290.50']],
      [[30, 'New Balance'], [200, '$265.00'], [300, 'Cash Access Line'], [480, '$400.00']],
      [[30, 'Payment Due Date:'], [200, '02/25/26'], [300, 'Minimum Payment Due:'], [480, '$25.00']],
    ],
    pages: [
      [
        ['Date of', '', ''],
        ['Transaction', 'Merchant Name or Transaction Description', '$ Amount'],
        ['PAYMENTS AND OTHER CREDITS', '', ''],
        ['01/10', 'AUTOMATIC PAYMENT - THANK YOU', '-450.00'],
        ['01/14', 'RIVERSIDE BOOKS RETURN', '-25.50'],
        ['PURCHASE', '', ''],
        ['12/30', 'CORNER MARKET SPRINGFIELD', '62.35'],
        ['01/04', 'NEW BALANCE BOSTON MA', '89.99'],
      ],
      [
        ['PURCHASE', '', ''],
        ['01/21', 'CITY TRANSIT RELOAD', '40.00'],
        ['01/26', 'HILLTOP DINER', '85.16'],
        ['FEES CHARGED', '', ''],
        ['01/28', 'FOREIGN TRANSACTION FEE', '13.00'],
        ['TOTAL FEES FOR THIS PERIOD', '', '$13.00'],
        ['2026 Totals Year-to-Date', '', ''],
      ],
    ],
    opening: -450,
    closing: -265,
    want: [
      ['2026-01-10', 450, 'AUTOMATIC PAYMENT'],
      ['2026-01-14', 25.5, 'RIVERSIDE BOOKS RETURN'],
      ['2025-12-30', -62.35, 'CORNER MARKET'],
      ['2026-01-04', -89.99, 'NEW BALANCE BOSTON'],
      ['2026-01-21', -40, 'CITY TRANSIT'],
      ['2026-01-26', -85.16, 'HILLTOP DINER'],
      ['2026-01-28', -13, 'FOREIGN TRANSACTION FEE'],
    ],
  },
  {
    id: 'card-us-undated-interest',
    title: 'US: "- $" payments, month names, interest printed without a date, due next January',
    currency: 'USD',
    columns: [{ x: 30 }, { x: 90 }, { x: 150 }, { r: 560 }],
    top: [
      [[30, 'Maple Grove Platinum Card']],
      [[30, 'Nov 24, 2026 - Dec 23, 2026  |  30 days in Billing Cycle']],
      [[30, 'Payment Due Date'], [200, 'Jan 18, 2027'], [300, 'Minimum Payment Due'], [480, '$35.00']],
      [[30, 'Previous Balance'], [480, '$300.00']],
      [[30, 'Payments'], [480, '- $100.00']],
      [[30, 'New Balance'], [480, '= $263.12']],
    ],
    pages: [
      [
        ['Trans Date', 'Post Date', 'Description', 'Amount'],
        ['Payments, Credits and Adjustments', '', '', ''],
        ['Dec 2', 'Dec 3', 'ONLINE PYMT', '- $100.00'],
        ['Transactions', '', '', ''],
        ['Nov 26', 'Nov 27', 'PINE STREET HARDWARE', '$41.20'],
        ['Dec 12', 'Dec 13', 'STREAMBOX MONTHLY', '$15.99'],
        ['Interest Charged', '', '', ''],
        ['Interest Charge on Purchases', '', '', '$5.93'],
        ['Interest Charge on Cash Advances', '', '', '$0.00'],
        ['Total Interest for This Period', '', '', '$5.93'],
      ],
    ],
    opening: -300,
    closing: -263.12,
    want: [
      ['2026-12-02', 100, 'ONLINE PYMT'],
      ['2026-11-26', -41.2, 'PINE STREET'],
      ['2026-12-12', -15.99, 'STREAMBOX'],
      ['2026-12-12', -5.93, 'Interest Charge on Purchases'],
    ],
  },
  {
    id: 'card-uk-cr',
    title: 'UK: CR after payments, a foreign purchase explained on its own line',
    currency: 'GBP',
    columns: [{ x: 30 }, { x: 110 }, { x: 190 }, { r: 540 }],
    top: [
      [[30, 'Thistle Bank Credit Card']],
      [[30, 'Statement date'], [150, '28 January 2026'], [300, 'Credit limit'], [450, '£3,500.00']],
      [[30, 'Previous balance'], [150, '£212.40'], [300, 'Available credit'], [450, '£3,289.11']],
      [[30, 'New balance'], [150, '£210.89'], [300, 'Minimum payment'], [450, '£5.00']],
    ],
    pages: [
      [
        ['Date', 'Posted', 'Description', 'Amount (£)'],
        ['02 Jan', '03 Jan', 'GREENWAY GROCERS LEEDS', '48.15'],
        ['09 Jan', '09 Jan', 'PAYMENT RECEIVED - THANK YOU', '212.40CR'],
        ['11 Jan', '12 Jan', 'CAFE LUMIERE PARIS', '17.94'],
        ['', '', 'EUR 20.60 at exchange rate 1.1483', '20.60'],
        ['19 Jan', '20 Jan', 'NORTHERN RAILWAYS', '144.80'],
      ],
    ],
    opening: -212.4,
    closing: -210.89,
    want: [
      ['2026-01-02', -48.15, 'GREENWAY'],
      ['2026-01-09', 212.4, 'PAYMENT RECEIVED'],
      ['2026-01-11', -17.94, 'CAFE LUMIERE'],
      ['2026-01-19', -144.8, 'NORTHERN RAILWAYS'],
    ],
  },
  {
    id: 'card-in-labels-above',
    title: 'India: labels above their values, reward points, foreign amount column, "Cr"',
    currency: 'INR',
    columns: [{ x: 30 }, { x: 110 }, { r: 345 }, { r: 440 }, { r: 560 }],
    top: [
      [[30, 'Saffron Bank Credit Card Statement']],
      [[30, 'Statement Date'], [160, 'Payment Due Date'], [290, 'Minimum Amount Due'], [430, 'Total Amount Due']],
      [[30, '20/01/2026'], [160, '08/02/2026'], [290, 'Rs. 620.00'], [430, 'Rs. 12,348.50']],
      [[30, 'Opening Balance'], [160, 'Payments/Credits'], [290, 'Purchases/Debits'], [430, 'Finance Charges']],
      [[30, '9,800.00'], [160, '9,800.00'], [290, '12,348.50'], [430, '0.00']],
    ],
    pages: [
      [
        ['Date', 'Transaction Description', 'Reward Points', 'Intl. Amount', 'Amount (in Rs.)'],
        ['24/12/2025', 'MONSOON MART PUNE', '42', '', '2,150.00'],
        ['02/01/2026', 'NETBANKING TRANSFER 0099', '', '', '9,800.00 Cr'],
        ['07/01/2026', 'CLOUDHOST INC', '18', 'USD 12.00', '1,098.50'],
        ['15/01/2026', 'BLUE KITE AIRLINES', '180', '', '9,100.00'],
      ],
    ],
    opening: -9800,
    closing: -12348.5,
    want: [
      ['2025-12-24', -2150, 'MONSOON MART PUNE'],
      ['2026-01-02', 9800, 'NETBANKING'],
      ['2026-01-07', -1098.5, 'CLOUDHOST INC'],
      ['2026-01-15', -9100, 'BLUE KITE'],
    ],
  },
  {
    id: 'card-de-minus-is-spent',
    title: 'Germany: the other way round, purchases end in "-" and payments in "+"',
    currency: 'EUR',
    columns: [{ x: 30 }, { x: 100 }, { x: 170 }, { r: 560 }],
    top: [
      [[30, 'Musterbank Kreditkartenabrechnung']],
      [[30, 'Abrechnungsdatum'], [200, '22.01.2026'], [300, 'Verfügungsrahmen'], [450, '2.500,00 EUR']],
    ],
    pages: [
      [
        ['Umsatz vom', 'gebucht am', 'Beschreibung', 'Betrag in EUR'],
        ['', '', 'Alter Saldo', '310,25-'],
        ['27.12.2025', '29.12.2025', 'Buchhandlung am Markt', '24,90-'],
        ['05.01.2026', '05.01.2026', 'Einzug des Rechnungsbetrages', '310,25+'],
        ['13.01.2026', '14.01.2026', 'Bahnreisen Muster', '1.089,00-'],
        ['', '', 'Neuer Saldo', '1.113,90-'],
      ],
    ],
    opening: -310.25,
    closing: -1113.9,
    want: [
      ['2025-12-27', -24.9, 'Buchhandlung'],
      ['2026-01-05', 310.25, 'Einzug'],
      ['2026-01-13', -1089, 'Bahnreisen'],
    ],
  },
  {
    id: 'card-au-two-columns',
    title: 'Australia: charges and payments in two columns',
    currency: 'AUD',
    columns: [{ x: 30 }, { x: 110 }, { r: 450 }, { r: 560 }],
    top: [
      [[30, 'Wattle Credit Union Low Rate Visa'], [400, 'All amounts in AUD']],
      [[30, 'Statement Period'], [200, '1 Jan 2026 - 31 Jan 2026'], [350, 'Credit limit'], [480, '$6,000.00']],
      [[30, 'Opening balance'], [200, '$820.00'], [350, 'Payment due date'], [480, '24 Feb 2026']],
      [[30, 'Closing balance'], [200, '$391.75'], [350, 'Minimum payment'], [480, '$30.00']],
    ],
    pages: [
      [
        ['Date', 'Details', 'Charges', 'Payments'],
        ['03/01/2026', 'HARBOUR FERRIES', '11.75', ''],
        ['16/01/2026', 'BPAY PAYMENT', '', '500.00'],
        ['25/01/2026', 'OUTBACK OUTFITTERS', '60.00', ''],
      ],
    ],
    opening: -820,
    closing: -391.75,
    want: [
      ['2026-01-03', -11.75, 'HARBOUR FERRIES'],
      ['2026-01-16', 500, 'BPAY'],
      ['2026-01-25', -60, 'OUTBACK'],
    ],
  },
  {
    id: 'card-no-marks',
    title: 'No marks at all: only the section titles say what is a payment',
    currency: 'USD',
    columns: [{ x: 30 }, { x: 110 }, { r: 560 }],
    top: [
      [[30, 'Juniper Savings Rewards Card']],
      [[30, 'Statement Closing Date'], [200, '01/31/2026'], [330, 'Credit Line'], [480, '$2,000.00']],
      [[30, 'Previous Balance'], [200, '$140.00'], [330, 'Minimum Payment'], [480, '$20.00']],
      [[30, 'New Balance'], [200, '$75.30']],
    ],
    pages: [
      [
        ['Date', 'Description', 'Amount'],
        ['Payments and Credits', '', ''],
        ['01/08/2026', 'MOBILE DEPOSIT 5521', '$140.00'],
        ['Purchases', '', ''],
        ['01/15/2026', 'LAKESIDE PHARMACY', '$22.80'],
        ['01/22/2026', 'PAYMENT SOLUTIONS CAFE', '$52.50'],
      ],
    ],
    opening: -140,
    closing: -75.3,
    want: [
      ['2026-01-08', 140, 'MOBILE DEPOSIT'],
      ['2026-01-15', -22.8, 'LAKESIDE'],
      ['2026-01-22', -52.5, 'PAYMENT SOLUTIONS CAFE'],
    ],
  },
  {
    id: 'card-br-fatura',
    title: 'Brazil: fatura with DD/MM dates',
    currency: 'BRL',
    columns: [{ x: 30 }, { x: 110 }, { r: 560 }],
    top: [
      [[30, 'Banco Ipê - Fatura do cartão de crédito']],
      [[30, 'Fechamento'], [200, '20/01/2026'], [330, 'Limite de crédito'], [480, 'R$ 5.000,00']],
      [[30, 'Vencimento'], [200, '28/01/2026'], [330, 'Pagamento mínimo'], [480, 'R$ 90,00']],
      [[30, 'Saldo anterior'], [200, 'R$ 640,00'], [330, 'Total desta fatura'], [480, 'R$ 302,49']],
    ],
    pages: [
      [
        ['Data', 'Descrição', 'Valor (R$)'],
        ['28/12', 'Pagamento recebido', '-640,00'],
        ['03/01', 'Padaria Boa Vista', '32,59'],
        ['11/01', 'Livraria Central', '269,90'],
      ],
    ],
    opening: -640,
    closing: -302.49,
    want: [
      ['2025-12-28', 640, 'Pagamento recebido'],
      ['2026-01-03', -32.59, 'Padaria'],
      ['2026-01-11', -269.9, 'Livraria'],
    ],
  },
  {
    id: 'card-running-balance',
    title: 'A running balance of what is owed',
    currency: 'SGD',
    columns: [{ x: 30 }, { x: 110 }, { r: 450 }, { r: 560 }],
    top: [
      [[30, 'Merlion Trust Credit Card Statement (SGD)']],
      [[30, 'Payment due date'], [200, '20 Feb 2026'], [330, 'Minimum payment'], [480, '50.00']],
    ],
    pages: [
      [
        ['Date', 'Description', 'Amount', 'Balance'],
        ['', 'PREVIOUS BALANCE', '', '1,000.00'],
        ['04 Jan 2026', 'HAWKER HOUSE', '12.50', '1,012.50'],
        ['10 Jan 2026', 'GIRO PAYMENT', '-1,000.00', '12.50'],
        ['18 Jan 2026', 'ORCHID CINEMA', '28.00', '40.50'],
      ],
    ],
    opening: -1000,
    want: [
      ['2026-01-04', -12.5, 'HAWKER'],
      ['2026-01-10', 1000, 'GIRO'],
      ['2026-01-18', -28, 'ORCHID'],
    ],
  },
];
