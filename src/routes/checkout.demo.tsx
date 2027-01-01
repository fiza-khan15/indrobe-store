import { createFileRoute, redirect } from '@tanstack/react-router';

// Sample page removed: send visitors home.
export const Route = createFileRoute('/checkout/demo')({
  beforeLoad: () => { throw redirect({ to: '/', replace: true }); },
});
