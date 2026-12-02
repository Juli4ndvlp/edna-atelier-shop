"use client";

import { useActionState } from "react";
import { updateOrderNotesAction, type ActionState } from "@/app/admin/actions";

const INITIAL_STATE: ActionState = { ok: false };

export function OrderNotesForm({
  orderId,
  orderCode,
  initialNotes,
}: {
  orderId: number;
  orderCode: string;
  initialNotes: string;
}) {
  const [state, action, pending] = useActionState(updateOrderNotesAction, INITIAL_STATE);

  return (
    <form action={action} className="mt-4 space-y-2 border-t border-ink/10 pt-3">
      <input type="hidden" name="id" value={orderId} />
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-ink/80">
          Notas internas o guía de envío ({orderCode})
        </span>
        <textarea
          name="notes"
          rows={2}
          maxLength={500}
          defaultValue={initialNotes}
          placeholder="Ej. Guía Interrapidísimo #12345 o acuerdo por WhatsApp…"
          className="input !min-h-16 !py-2 !text-sm"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-md border border-ink/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-ink hover:text-white disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar nota"}
        </button>
        {state.message && (
          <span role="status" className="text-xs font-semibold text-olive">
            {state.message}
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-xs font-semibold text-burgundy-deep">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
