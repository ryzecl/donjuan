import { AccountExportError, createAccountExport } from "@/lib/account/export";
import { createClient } from "@/lib/supabase/server";

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return Response.json({ error: "Authentication required." }, { status: 401, headers: privateHeaders });
    }

    const exportData = await createAccountExport(supabase, user.id, user.email ?? null);
    const filename = `donjuan-account-export-${new Date().toISOString().slice(0, 10)}.json`;
    return new Response(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        ...privateHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AccountExportError) {
      const status = error.code === "not_found" ? 404 : error.code === "changed_during_export" ? 409 : 500;
      return Response.json({ error: error.message }, { status, headers: privateHeaders });
    }
    return Response.json({ error: "Could not export account data." }, { status: 500, headers: privateHeaders });
  }
}
