import { Metadata } from 'next';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
  },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  // `admin-root` marca todo /admin (login y desafío MFA incluidos) para que
  // globals.css no le aplique el root de 14px del sitio público a ≤375px.
  // `contents`: no crea caja, no cambia el layout.
  return <div className="admin-root contents">{children}</div>;
}
