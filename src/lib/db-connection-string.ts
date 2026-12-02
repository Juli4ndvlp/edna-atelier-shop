/**
 * pg 8 (pg-connection-string v2) interpreta `sslmode=require`, `prefer` y
 * `verify-ca` como equivalentes a `verify-full`. Supabase presenta una cadena
 * de certificados que no pasa esa verificación, así que restauramos la semántica
 * libpq de `require` añadiendo `uselibpqcompat=true`.
 *
 * Se manipula el texto original en lugar de reconstruir la URL para no alterar
 * contraseñas con caracteres especiales.
 */
const MODES_NEEDING_LIBPQ_COMPAT = new Set(["require", "prefer", "verify-ca"]);

export function normalizeDatabaseUrl(value: string): string {
  // La búsqueda empieza después de las credenciales: una contraseña puede contener '?'.
  const credentialsEnd = value.lastIndexOf("@");
  const queryStart = value.indexOf("?", credentialsEnd >= 0 ? credentialsEnd : 0);
  if (queryStart < 0) return value;

  const params = new URLSearchParams(value.slice(queryStart + 1));
  const mode = params.get("sslmode")?.toLowerCase();
  if (!mode || !MODES_NEEDING_LIBPQ_COMPAT.has(mode)) return value;
  if (params.get("uselibpqcompat")?.toLowerCase() === "true") return value;

  return `${value}&uselibpqcompat=true`;
}
