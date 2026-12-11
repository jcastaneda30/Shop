import type { AppThunk } from '@/app/store';
import { goToStep } from './checkoutSlice';

// Leaving the summary always drops the card token: it is single use and was made for this summary,
// so going back (or closing) means the card has to be entered again.
export function leaveSummary(destination: 'form' | 'idle'): AppThunk {
  return (dispatch, _getState, extra) => {
    extra.cardTokenVault.clear();
    dispatch(goToStep(destination));
  };
}
