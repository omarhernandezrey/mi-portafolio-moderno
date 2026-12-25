"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Trash2, Loader2 } from "lucide-react";
import { useAdminToast } from "@/hooks/useAdminToast";
import { adminFetch } from "@/lib/admin/client-fetch";
import { AdminButton, ConfirmDialog } from "@/components/admin/ui";

/** Botón de solo icono: 44 px de objetivo táctil, nombre accesible por `aria-label`. */
const SOLO_ICONO = "w-11 shrink-0 !px-0";

export default function FeedCommentRowActions({
  commentId,
  status,
  canWrite,
  canDelete,
}: {
  commentId: string;
  status: "published" | "hidden";
  canWrite: boolean;
  canDelete: boolean;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const router = useRouter();
  const toast = useAdminToast();

  const toggleStatus = async () => {
    setLoading("status");
    try {
      await adminFetch(`/api/admin/feed/comments/${commentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: status === "published" ? "hidden" : "published" }),
      });
      toast.success(status === "published" ? "Comentario ocultado" : "Comentario restaurado");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar");
    } finally {
      setLoading(null);
    }
  };

  const handleDelete = async () => {
    setLoading("delete");
    try {
      await adminFetch(`/api/admin/feed/comments/${commentId}`, { method: "DELETE" });
      toast.success("Comentario eliminado");
      setConfirmando(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar");
    } finally {
      setLoading(null);
    }
  };

  if (!canWrite) {
    return <span className="text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">Solo lectura</span>;
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <AdminButton
        onClick={toggleStatus}
        disabled={loading !== null}
        title={status === "published" ? "Ocultar" : "Publicar"}
        aria-label={status === "published" ? "Ocultar" : "Publicar"}
        className={SOLO_ICONO}
      >
        {loading === "status" ? (
          <Loader2 size={20} className="shrink-0 animate-spin" aria-hidden="true" />
        ) : status === "published" ? (
          <EyeOff size={20} className="shrink-0" aria-hidden="true" />
        ) : (
          <Eye size={20} className="shrink-0" aria-hidden="true" />
        )}
      </AdminButton>

      {canDelete && (
        <AdminButton
          variant="danger"
          onClick={() => setConfirmando(true)}
          disabled={loading !== null}
          title="Eliminar"
          aria-label="Eliminar"
          className={SOLO_ICONO}
        >
          {loading === "delete" ? (
            <Loader2 size={20} className="shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 size={20} className="shrink-0" aria-hidden="true" />
          )}
        </AdminButton>
      )}

      <ConfirmDialog
        open={confirmando}
        onClose={() => setConfirmando(false)}
        onConfirm={handleDelete}
        title="Eliminar comentario"
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        tone="danger"
        busy={loading === "delete"}
      />
    </div>
  );
}
