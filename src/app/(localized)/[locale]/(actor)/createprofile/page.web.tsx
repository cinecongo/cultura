import { actorProfilePage, actorProfilePageMetadata } from '@/components/actor/actor-profile-page';

const SEGMENT = 'createprofile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const generateMetadata = actorProfilePageMetadata(SEGMENT);

export default actorProfilePage(SEGMENT);
