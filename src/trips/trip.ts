import { parseInr } from './money';

export type TripDraft = {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  budget: string;
};

export type Trip = Omit<TripDraft, 'budget'> & { budgetPaise: number };
export type TripSummary = Trip & { id: string };
export type TripDetails = TripSummary & {
  inviteCode: string;
  creatorId: string;
  members: { id: string; name: string }[];
};
export type TripErrors = Partial<Record<keyof TripDraft, string>>;

export const emptyDraft: TripDraft = {
  name: '',
  destination: '',
  startDate: '',
  endDate: '',
  budget: '',
};

type Validation = { trip: Trip } | { errors: TripErrors };

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;

  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTrip(draft: TripDraft): Validation {
  const name = draft.name.trim();
  const destination = draft.destination.trim();
  const startDate = draft.startDate.trim();
  const endDate = draft.endDate.trim();
  const budget = parseInr(draft.budget);
  const errors: TripErrors = {};

  if (!name) errors.name = 'Enter a trip name.';
  if (!destination) errors.destination = 'Enter a destination.';

  if (!startDate) errors.startDate = 'Choose a start date.';
  else if (!isCalendarDate(startDate)) errors.startDate = 'Enter a valid date in YYYY-MM-DD format.';

  if (!endDate) errors.endDate = 'Choose an end date.';
  else if (!isCalendarDate(endDate)) errors.endDate = 'Enter a valid date in YYYY-MM-DD format.';
  else if (!errors.startDate && endDate < startDate) {
    errors.endDate = 'Choose an end date on or after the start date.';
  }

  if (budget.error === 'required') errors.budget = 'Enter a budget per person.';
  else if (budget.error === 'invalid') {
    errors.budget = 'Enter an amount with up to two decimal places, like 5000.50.';
  } else if (budget.error === 'nonpositive') errors.budget = 'Enter a budget greater than ₹0.';
  else if (budget.error === 'too-large') errors.budget = 'Enter a smaller budget.';

  if (budget.amountPaise === undefined || Object.keys(errors).length > 0) return { errors };

  return { trip: { name, destination, startDate, endDate, budgetPaise: budget.amountPaise } };
}

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatTripDate(value: string) {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

export function formatTripRange(start: string, end: string) {
  return start === end ? formatTripDate(start) : `${formatTripDate(start)} – ${formatTripDate(end)}`;
}
