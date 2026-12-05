/**
 * Fixed-precision CAD ($) money utilities using integer cents.
 * Never uses floating-point arithmetic for monetary calculations.
 */

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export function parseAmountToCents(value: string | number): number {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!AMOUNT_PATTERN.test(raw)) {
    throw new Error(`Invalid dollar amount: "${value}".`);
  }
  const [dollarsPart = "0", centsPart = ""] = raw.split(".");
  const dollars = Number.parseInt(dollarsPart, 10);
  const cents = Number.parseInt(centsPart.padEnd(2, "0"), 10);
  const total = dollars * 100 + cents;
  if (!Number.isSafeInteger(total)) {
    throw new Error(`Amount exceeds safe integer range: "${value}".`);
  }
  return total;
}

export function centsToDollarDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error(`Invalid cents value: ${cents}`);
  }
  const dollars = Math.floor(cents / 100);
  const rem = cents % 100;
  return `${dollars}.${rem.toString().padStart(2, "0")}`;
}

export function formatCadFromCents(cents: number): string {
  const decimal = centsToDollarDecimal(cents);
  const [dollarsPart = "0", centsPart = "00"] = decimal.split(".");
  const formattedDollars = new Intl.NumberFormat("en-CA").format(
    Number.parseInt(dollarsPart, 10)
  );
  return `$${formattedDollars}.${centsPart}`;
}

export function sumAmountsToCents(
  amounts: ReadonlyArray<string | number>
): number {
  return amounts.reduce<number>(
    (acc, amount) => acc + parseAmountToCents(amount),
    0
  );
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const SCALES = ["", "Thousand", "Million", "Billion"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one > 0 ? `${TENS[ten]} ${ONES[one]}` : (TENS[ten] ?? "");
}

function threeDigitsToWords(n: number): string {
  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));
  return parts.join(" ");
}

function integerToWords(num: number): string {
  if (num === 0) return "Zero";

  const chunks: string[] = [];
  let remaining = num;
  let scaleIndex = 0;

  while (remaining > 0) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const words = threeDigitsToWords(chunk);
      const scale = SCALES[scaleIndex];
      chunks.unshift(scale ? `${words} ${scale}` : words);
    }
    remaining = Math.floor(remaining / 1000);
    scaleIndex += 1;
  }

  return chunks.join(" ");
}

export function amountToCanadianDollarsWords(value: string | number): string {
  const totalCents = parseAmountToCents(value);
  const dollars = Math.floor(totalCents / 100);
  const cents = totalCents % 100;

  const dollarWords = `${integerToWords(dollars)} ${
    dollars === 1 ? "Dollar" : "Dollars"
  }`;

  if (cents === 0) {
    return `${dollarWords} Only`;
  }

  const centWords = `${twoDigitsToWords(cents)} ${
    cents === 1 ? "Cent" : "Cents"
  }`;
  return `${dollarWords} and ${centWords} Only`;
}
