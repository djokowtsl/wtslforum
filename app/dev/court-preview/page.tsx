import { notFound } from 'next/navigation';
import CourtPreviewClient from './CourtPreviewClient';

// Development-only page: the 3D court with a made-up rally position, to check how the
// renderer looks without a live match, a replay file or the database.
// Not available in production unless WTSL_COURT_PREVIEW=1.
export default function CourtPreviewPage() {
  if (process.env.NODE_ENV === 'production' && process.env.WTSL_COURT_PREVIEW !== '1') notFound();
  return <CourtPreviewClient />;
}
