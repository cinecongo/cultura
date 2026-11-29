import { spacePage, spacePageMetadata } from '@/components/auth/guard-page';
import { ActorVerificationPanel } from '@/components/moderation/actor-verification-panel';
import { ModerationPanel } from '@/components/moderation/moderation-panel';

const SPACE = 'adminSpace' as const;
const SEGMENT = 'espaceadmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const generateMetadata = spacePageMetadata(SPACE, SEGMENT);

export default spacePage(SPACE, SEGMENT, (locale) => (
  <div data-space-content="adminSpace" className="mt-8">
    <ModerationPanel locale={locale} />
    <ActorVerificationPanel locale={locale} />
  </div>
));
