import { notFound } from 'next/navigation';
import ExportLab from './ExportLab';

export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <ExportLab />;
}
