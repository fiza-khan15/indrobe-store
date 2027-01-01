import { createFileRoute } from '@tanstack/react-router';
import { PrivacyPage } from '@/components/policy-pages';
export const Route = createFileRoute('/privacy')({ head: () => ({ meta: [{ title: 'Privacy policy | Indrobe' }, { name: 'description', content: 'Privacy policy for buying and selling on Indrobe.' }] }), component: PrivacyPage });
