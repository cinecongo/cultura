import {
  annonceCreatePage,
  annonceCreatePageMetadata,
} from '@/components/annonce/annonce-create-page';

const SEGMENT = 'createannouncement';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const generateMetadata = annonceCreatePageMetadata(SEGMENT);
export default annonceCreatePage(SEGMENT);
