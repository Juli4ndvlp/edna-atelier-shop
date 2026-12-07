"use client";

import { useState } from "react";
import { deleteNewsletterAction } from "@/app/admin/actions";

export function NewsletterSubscriberRow({
  id,
  email,
  formattedDate,
}: {
  id: number;
  email: string;
  formattedDate: string;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <tr className="border-b border-ink/10 last:border-0">
      <td className="p-3 font-medium text-ink">{email}</td>
      <td className="p-3 text-ink/75">{formattedDate}</td>
      <td className="p-3 text-right">
        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Eliminar suscriptor ${email}`}
            className="min-h-11 rounded border border-burgundy-deep/35 bg-white px-3.5 py-1.5 text-xs font-semibold text-burgundy-deep hover:bg-burgundy-deep hover:text-white"
          >
            Eliminar
          </button>
        ) : (
          <div className="inline-flex flex-wrap items-center justify-end gap-2">
            <form action={deleteNewsletterAction} className="inline">
              <input type="hidden" name="id" value={id} />
              <button
                type="submit"
                aria-label={`Confirmar eliminación de ${email}`}
                className="min-h-11 rounded border border-burgundy-deep bg-burgundy-deep px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                Confirmar
              </button>
            </form>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="btn-outline !px-3 !py-1.5 text-xs"
            >
              Cancelar
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
