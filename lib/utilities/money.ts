/**
 * Fixed-precision INR money utilities using integer paise.
 * Never uses floating-point arithmetic for monetary calculations.
 */

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export function parseInrToPaise(value: string | number): number {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!AMOUNT_PATTERN.test(raw)) {
    throw new Error(`Invalid INR amount: "${value}".`);
  }
  const [rupeesPart = "0", paisePart = ""] = raw.split(".");
  const rupees = Number.parseInt(rupeesPart, 10);
  const paise = Number.parseInt(paisePart.padEnd(2, "0"), 10);
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total)) {
    throw new Error(`Amount exceeds safe integer range: "${value}".`);
  }
  return total;
}

export function paiseToInrDecimal(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new Error(`Invalid paise value: ${paise}`);
  }
  const rupees = Math.floor(paise / 100);
  const rem = paise % 100;
  return `${rupees}.${rem.toString().padStart(2, "0")}`;
}

export function formatInrFromPaise(paise: number): string {
  const decimal = paiseToInrDecimal(paise);
  const [rupeesPart = "0", paisePart = "00"] = decimal.split(".");
  const formattedRupees = new Intl.NumberFormat("en-IN").format(
    Number.parseInt(rupeesPart, 10)
  );
  return `₹${formattedRupees}.${paisePart}`;
}

export function sumInrAmountsToPaise(
  amounts: ReadonlyArray<string | number>
): number {
  return amounts.reduce<number>(
    (acc, amount) => acc + parseInrToPaise(amount),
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

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one > 0 ? `${TENS[ten]} ${ONES[one]}` : (TENS[ten] ?? "");
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";

  const parts: string[] = [];
  const crores = Math.floor(num / 10000000);
  const lakhs = Math.floor((num % 10000000) / 100000);
  const thousands = Math.floor((num % 100000) / 1000);
  const hundreds = Math.floor((num % 1000) / 100);
  const remainder = num % 100;

  if (crores > 0) parts.push(`${integerToIndianWords(crores)} Crore`);
  if (lakhs > 0) parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${twoDigitsToWords(thousands)} Thousand`);
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));

  return parts.join(" ");
}

export function amountToIndianRupeesWords(value: string | number): string {
  const totalPaise = parseInrToPaise(value);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  const rupeeWords = `${integerToIndianWords(rupees)} ${
    rupees === 1 ? "Rupee" : "Rupees"
  }`;

  if (paise === 0) {
    return `${rupeeWords} Only`;
  }

  const paiseWords = `${twoDigitsToWords(paise)} ${
    paise === 1 ? "Paise" : "Paise"
  }`;
  return `${rupeeWords} and ${paiseWords} Only`;
}
