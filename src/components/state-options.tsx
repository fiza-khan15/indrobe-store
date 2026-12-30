import { INDIAN_STATES } from '@/lib/states';

export const STATE_LIST_ID = 'indian-states';
/** Put once on a page with a state field. The field uses list={STATE_LIST_ID}, so people can pick or type. */
export function StateOptions() { return <datalist id={STATE_LIST_ID}>{INDIAN_STATES.map(state => <option key={state} value={state}/>)}</datalist>; }
