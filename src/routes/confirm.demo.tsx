import { createFileRoute, redirect } from '@tanstack/react-router';

// Sample page removed: send visitors home.
export const Route = createFileRoute('/confirm/demo')({
  beforeLoad: () => { throw redirect({ to: '/', replace: true }); },
});
