// Bank account numbers are stored scrambled (see the payout encryption change). Until that is switched on, values pass through unchanged.
export async function revealAccountNumber(stored: string): Promise<string> { return stored; }
