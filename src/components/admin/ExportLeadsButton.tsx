"use client";

import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminButtonClasses } from '@/components/admin/ui/AdminButton';
import { toCSV } from '@/lib/csv';
import type { Lead } from '@/lib/admin/types';

interface ExportLeadsButtonProps {
  leads: Lead[];
}

export default function ExportLeadsButton({ leads }: ExportLeadsButtonProps) {
  const [isExporting, setIsExporting] = useState(false);
  const toast = useAdminToast();

  const exportToCSV = () => {
    setIsExporting(true);
    try {
      if (leads.length === 0) {
        toast.warning('No hay leads en esta página para exportar');
        return;
      }

      // Definir cabeceras
      const headers = ["ID", "Nombre", "Email", "Teléfono", "Empresa", "Tipo", "Servicio", "Presupuesto", "Plazo", "Estado", "Fecha"];
      
      // Mapear datos
      const rows = leads.map(lead => [
        lead.id,
        lead.name || "",
        lead.email || "",
        lead.phone || "",
        lead.company || "",
        lead.type || "",
        lead.service_requested || "",
        lead.budget || "",
        lead.timeline || "",
        lead.status || "",
        new Date(lead.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })
      ]);

      // Unir todo en formato CSV (usando punto y coma para mejor compatibilidad con Excel en regiones latinas)
      const csvContent = `\uFEFF${toCSV([headers, ...rows], ';')}`;

      // Crear el archivo y descargar
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `leads_omar_portafolio_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      toast.success(`${leads.length} leads de esta página exportados correctamente`);
    } catch (error) {
      console.error("Error exporting leads:", error);
      toast.error('Error al exportar los leads');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button 
      onClick={exportToCSV}
      disabled={isExporting}
      className={adminButtonClasses({ size: 'sm' })}
    >
      <Download size={18} aria-hidden="true" className="shrink-0" />
      <span>{isExporting ? 'Exportando...' : `Exportar página (${leads.length})`}</span>
    </button>
  );
}
