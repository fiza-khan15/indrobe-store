import { createFileRoute } from '@tanstack/react-router';
import { TermsPage } from '@/components/policy-pages';
export const Route = createFileRoute('/terms')({ head: () => ({ meta: [{ title: 'Terms of use | Indrobe' }, { name: 'description', content: 'Terms of use for buying and selling on Indrobe.' }] }), component: TermsPage });
