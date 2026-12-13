export function parseInr(input: string) {
  const value = input.trim();
  if (!value) return { error: 'required' as const };
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value)) return { error: 'invalid' as const };

  const [rupees, paise = ''] = value.split('.');
  const amountPaise = Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
  if (amountPaise <= 0) return { error: 'nonpositive' as const };
  if (!Number.isSafeInteger(amountPaise)) return { error: 'too-large' as const };
  return { amountPaise };
}

const rupeeFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function formatMoney(amountPaise: number, formatRupees: (rupees: number) => string) {
  const paise = amountPaise % 100;
  const rupees = (amountPaise - paise) / 100;
  return formatRupees(rupees) + (paise ? `.${String(paise).padStart(2, '0')}` : '');
}

export function formatInr(amountPaise: number) {
  return `₹${formatMoney(amountPaise, (rupees) => rupeeFormatter.format(rupees))}`;
}

export function inrInputValue(amountPaise: number) {
  return formatMoney(amountPaise, String);
}
