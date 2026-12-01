import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import RobotLab from '@/components/robot/lab/RobotLab';
import { serverEnv } from '@/config/env';

// La variable se lee en cada petición (no en el build) y la página no se indexa.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function RobotLabPage() {
  if (serverEnv.ROBOT_LAB_ENABLED !== 'true') notFound();
  return <RobotLab />;
}
