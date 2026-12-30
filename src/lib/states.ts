/** Every Indian state and union territory, spelled the way couriers expect. */
export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal',
] as const;

const normal = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase().replace(/&/g, 'and');
const ALIASES: Record<string, (typeof INDIAN_STATES)[number]> = { 'nct of delhi': 'Delhi', 'new delhi': 'Delhi', orissa: 'Odisha', pondicherry: 'Puducherry', uttaranchal: 'Uttarakhand' };

/** The proper state name for what someone typed, ignoring capitals and spacing, or null if it is not a real state. */
export function matchState(input: string): string | null {
  const key = normal(input);
  return INDIAN_STATES.find(state => normal(state) === key) ?? ALIASES[key] ?? null;
}
export const STATE_ERROR = 'Choose your state from the list.';
