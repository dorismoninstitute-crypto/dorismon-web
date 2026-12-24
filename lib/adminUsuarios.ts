// INV-17 — Cargar TODOS los usuarios de un rol para los selectores del admin.
//
// El servidor limita GET /admin/users a limit <= 100 (limit=500 responde 422).
// Por eso pedimos páginas de 100 y seguimos mientras falten resultados según
// "total", con un tope de seguridad de 10 páginas (1000 usuarios).

export const ADMIN_USERS_PAGE_LIMIT = 100;
export const ADMIN_USERS_MAX_PAGES = 10;

export type AdminUsersPage = { items?: any[]; total?: number } | any[] | null | undefined;
export type AdminUsersFetcher = (params: { page: number; limit: number; role: string }) => Promise<AdminUsersPage>;

export type CargarUsuariosResultado = {
  usuarios: any[];
  /** true si se alcanzó el tope de páginas y aún quedaban usuarios por traer */
  truncado: boolean;
};

export async function cargarTodosLosUsuarios(
  fetchPage: AdminUsersFetcher,
  role: string,
  opts: { pageLimit?: number; maxPages?: number } = {},
): Promise<CargarUsuariosResultado> {
  // Nunca pedir más de 100 por página, aunque quien llame pase otro valor.
  const limit = Math.max(1, Math.min(opts.pageLimit ?? ADMIN_USERS_PAGE_LIMIT, ADMIN_USERS_PAGE_LIMIT));
  const maxPages = Math.max(1, opts.maxPages ?? ADMIN_USERS_MAX_PAGES);

  const acumulado: any[] = [];
  let total: number | null = null;
  let truncado = false;

  for (let page = 1; page <= maxPages; page++) {
    const r = await fetchPage({ page, limit, role });
    const items: any[] = Array.isArray(r) ? r : Array.isArray((r as any)?.items) ? (r as any).items : [];
    if (!Array.isArray(r) && typeof (r as any)?.total === "number") total = (r as any).total;
    acumulado.push(...items);

    const faltan = total !== null ? acumulado.length < total : items.length === limit;
    if (!faltan || items.length === 0) break;
    if (page === maxPages) truncado = true;
  }

  const vistos = new Set<string>();
  const usuarios = acumulado
    .filter((u) => u && u.is_active !== false)
    .filter((u) => {
      const k = String(u.id);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .sort((a, b) =>
      String(a.full_name || a.email || "").localeCompare(String(b.full_name || b.email || ""), "es", { sensitivity: "base" }),
    );

  return { usuarios, truncado };
}
