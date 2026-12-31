import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabaseServer";
import { requireAdmin } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { respuestaErrorBd } from '@/lib/admin/errorBd';

const patchSchema = z.object({
  status: z.enum(["published", "hidden"]),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin("assistant");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await req.json();
  const result = patchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const { data, error } = await supabaseServer
    .from("feed_comments")
    .update({ status: result.data.status })
    .eq("id", id)
    .select("id, status")
    .single();

  if (error) return respuestaErrorBd(error, 'admin/feed/comments/[id]');

  await writeAuditLog(auth.actor, {
    action: "feed_comment.update",
    resourceType: "feed_comment",
    resourceId: id,
    metadata: result.data,
  });

  return NextResponse.json({ comment: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin("owner");
  if (!auth.ok) return auth.response;

  const { id } = await params;

  const { data, error } = await supabaseServer
    .from("feed_comments")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return respuestaErrorBd(error, 'admin/feed/comments/[id]');

  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  }

  await writeAuditLog(auth.actor, {
    action: "feed_comment.delete",
    resourceType: "feed_comment",
    resourceId: id,
  });

  return NextResponse.json({ success: true });
}
