"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { ChevronLeft, Download } from "lucide-react";

const CertificatePage = () => {
  const router = useRouter();
  const params = useParams();

  // Verificar si params.certificatePath es un arreglo antes de usar join
  const certificatePath = Array.isArray(params.certificatePath)
    ? params.certificatePath.join("/")
    : params.certificatePath || "";

  if (!certificatePath) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-text-main">
        <p>Certificado no encontrado.</p>
      </div>
    );
  }

  const certificateUrl = `/${decodeURIComponent(certificatePath)}`;

  return (
    <div className="site-wrap flex min-h-screen flex-col items-center justify-center gap-8 bg-background pb-12 pt-28 text-text-main">
      <h1 className="site-kicker">Certificado Completo</h1>
      <div className="max-w-full rounded-card border border-[color:var(--site-line)] bg-card-bg p-3 sm:p-4">
        <Image
          src={certificateUrl}
          alt="Certificado Completo"
          width={800}
          height={600}
          className="max-h-[75vh] max-w-full rounded-field object-contain"
          priority
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <a href={certificateUrl} download className="site-btn site-btn--primary">
          <Download size={16} aria-hidden />
          Descargar Certificado
        </a>
        <button type="button" onClick={() => router.back()} className="site-btn site-btn--ghost">
          <ChevronLeft size={16} aria-hidden />
          Volver
        </button>
      </div>
    </div>
  );
};

export default CertificatePage;
