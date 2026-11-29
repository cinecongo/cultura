import { spacePage, spacePageMetadata } from '@/components/auth/guard-page';
import { ModerationPanel } from '@/components/moderation/moderation-panel';

const SPACE = 'adminSpace' as const;
const SEGMENT = 'espaceadmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const generateMetadata = spacePageMetadata(SPACE, SEGMENT);

export default spacePage(SPACE, SEGMENT, (locale) => <ModerationPanel locale={locale} />);
