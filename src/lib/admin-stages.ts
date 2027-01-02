export const stageLabels = {
  needs_packing: 'Waiting for the creator to pack', packed: 'Packed, courier not booked', courier_booked: 'Courier booked',
  delivered: 'Delivered, payout due', payout_sent: 'Payout sent', refunded: 'Refunded',
} as const;
export type Stage = keyof typeof stageLabels;
