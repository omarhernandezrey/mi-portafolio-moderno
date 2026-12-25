"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Pin, PinOff, Trash2, Loader2 } from "lucide-react";
import { useAdminToast } from "@/hooks/useAdminToast";
import { adminFetch } from "@/lib/admin/client-fetch";
import { AdminButton, ConfirmDialog } from "@/components/admin/ui";

/** Botón de solo icono: 44 px de objetivo táctil, nombre accesible por `aria-label`. */
const SOLO_ICONO = "w-11 shrink-0 !px-0";

export default function FeedPostRowActions({
  postId,
  status,
  pinned,
  canWrite,
  canPin,
  canDelete,
}: {
  postId: string;
  status: "published" | "hidden";
  pinned: boolean;
  canWrite: boolean;
  canPin: boolean;
  canDelete: boolean;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const router = useRouter();
  const toast = useAdminToast();

  const patch = async (body: Record<string, unknown>, key: string, successMsg: string) => {
    setLoading(key);
    try {
      await adminFetch(`/api/admin/feed/posts/${postId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      toast.success(successMsg);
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
      await adminFetch(`/api/admin/feed/posts/${postId}`, { method: "DELETE" });
      toast.success("Publicación eliminada");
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
        onClick={() =>
          patch(
            { status: status === "published" ? "hidden" : "published" },
            "status",
            status === "published" ? "Publicación ocultada" : "Publicación restaurada"
          )
        }
        disabled={loading !== null}
        title={status === "published" ? "Ocultar" : "Publicar"}
        aria-label={status === "published" ? "Ocultar publicación" : "Publicar publicación"}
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

      {canPin && (
        <AdminButton
          onClick={() => patch({ pinned: !pinned }, "pin", pinned ? "Publicación desfijada" : "Publicación fijada")}
          disabled={loading !== null}
          title={pinned ? "Desfijar" : "Fijar"}
          aria-label={pinned ? "Desfijar publicación" : "Fijar publicación"}
          className={`${SOLO_ICONO} ${pinned ? "!border-primary/30 !text-primary" : ""}`}
        >
          {loading === "pin" ? (
            <Loader2 size={20} className="shrink-0 animate-spin" aria-hidden="true" />
          ) : pinned ? (
            <PinOff size={20} className="shrink-0" aria-hidden="true" />
          ) : (
            <Pin size={20} className="shrink-0" aria-hidden="true" />
          )}
        </AdminButton>
      )}

      {canDelete && (
        <AdminButton
          variant="danger"
          onClick={() => setConfirmando(true)}
          disabled={loading !== null}
          title="Eliminar"
          aria-label="Eliminar publicación"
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
        title="Eliminar publicación"
        description="Se eliminarán también sus comentarios y likes. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        tone="danger"
        busy={loading === "delete"}
      />
    </div>
  );
}
