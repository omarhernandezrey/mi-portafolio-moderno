"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Pin, PinOff, Trash2, Loader2 } from "lucide-react";
import { useAdminToast } from "@/hooks/useAdminToast";
import { adminFetch } from "@/lib/admin/client-fetch";
import { ConfirmDialog } from "@/components/admin/ui";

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
    return <span className="text-2xs text-text-muted font-semibold uppercase tracking-[0.06em]">Solo lectura</span>;
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button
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
        className="w-9 h-9 rounded-field p-0 bg-admin-raised/50 border border-admin-line flex items-center justify-center text-text-muted hover:text-admin-ink hover:border-primary/30 transition-all disabled:opacity-50"
      >
        {loading === "status" ? <Loader2 size={14} className="animate-spin" /> : status === "published" ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>

      {canPin && (
        <button
          onClick={() => patch({ pinned: !pinned }, "pin", pinned ? "Publicación desfijada" : "Publicación fijada")}
          disabled={loading !== null}
          title={pinned ? "Desfijar" : "Fijar"}
          aria-label={pinned ? "Desfijar publicación" : "Fijar publicación"}
          className={`w-9 h-9 rounded-field p-0 border flex items-center justify-center transition-all disabled:opacity-50 ${
            pinned ? "bg-primary/10 border-primary/30 text-primary" : "bg-admin-raised/50 border-admin-line text-text-muted hover:text-admin-ink hover:border-primary/30"
          }`}
        >
          {loading === "pin" ? <Loader2 size={14} className="animate-spin" /> : pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </button>
      )}

      {canDelete && (
        <button
          onClick={() => setConfirmando(true)}
          disabled={loading !== null}
          title="Eliminar"
          aria-label="Eliminar publicación"
          className="w-9 h-9 rounded-field p-0 bg-admin-raised/50 border border-admin-line flex items-center justify-center text-admin-danger hover:bg-admin-danger/10 hover:border-admin-danger/30 transition-all disabled:opacity-50"
        >
          {loading === "delete" ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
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
