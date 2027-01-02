import type { MaterialIcons } from "@expo/vector-icons";
import { puedeVerSeccion, type PermisosSeccion } from "@core/permisos";
import type { EntradaPestanas } from "@shared/pestana-inicial";
import { localized, localizedList, t } from "@/core/i18n";

type Icono = keyof typeof MaterialIcons.glyphMap;

/**
 * Menú del panel dentro de la app (HU-DS-11, D-34; menú v2 en HU-UX-11, D-37):
 * la misma lista que el sidebar del panel web (`components/shell/nav.ts`), con
 * una entrada por tarea y sus pestañas. Cada pestaña apunta a un módulo de la
 * app y a su pestaña interna; la entrada se ve si el usuario puede ver al menos
 * una pestaña y abre la primera permitida. Las claves estables son el `id` de
 * la entrada (testID `cajon-item-<id>`), `modulo`, `pestana` y `seccion` (RBAC,
 * ADR-0047); los labels son reemplazables.
 *
 * Solo se mapean pantallas que ya existen en la app: las pestañas del panel web
 * sin pantalla aquí (Agentes, Suscripciones, Pruebas…) se omiten.
 */

export type ModuloPanel =
  | "inicio"
  | "conversaciones"
  | "cobranza"
  | "comercio"
  | "calendario"
  | "suscripciones"
  | "agentes"
  | "negocio"
  | "seguridad"
  | "configuracion"
  | "herramientas"
  | "busqueda"
  | "catalogo";

/** Orden fijo de los módulos en el shell (y destino del back: el primero visible). */
export const ORDEN_MODULOS: readonly ModuloPanel[] = [
  "inicio",
  "conversaciones",
  "cobranza",
  "comercio",
  "calendario",
  "suscripciones",
  "agentes",
  "negocio",
  "seguridad",
  "configuracion",
  "herramientas",
  "busqueda",
  "catalogo",
];

/**
 * Módulo → título del header cuando el destino no dice pestaña (back del
 * sistema) y, si tiene stack propio, el nombre de su pantalla raíz. Con pestaña,
 * el header lleva el nombre de la entrada del cajón (`tituloDeDestino`).
 */
export const MODULOS_PANEL: Record<
  ModuloPanel,
  { label: string; raizStack?: string }
> = localized(() => ({
  inicio: { label: t("Overview") },
  conversaciones: { label: t("Conversations"), raizStack: "Operacion" },
  cobranza: { label: t("Collections"), raizStack: "CobranzaAdmin" },
  comercio: { label: t("Sales") },
  calendario: { label: t("Scheduling") },
  suscripciones: { label: t("Subscriptions") },
  agentes: { label: t("Agents") },
  negocio: { label: t("Usage & plan") },
  seguridad: { label: t("Security") },
  configuracion: { label: t("Settings") },
  herramientas: { label: t("Failed messages") },
  busqueda: { label: t("Search") },
  catalogo: { label: t("UI catalog") },
}));

/** Pestaña de una entrada: destino real en la app y su clave RBAC. */
export interface PestanaMenuPanel {
  label: string;
  modulo: ModuloPanel;
  /** Pestaña interna de la pantalla del módulo; sin pestaña = pantalla única. */
  pestana?: string;
  /**
   * Clave RBAC igual a la del panel. `null` = siempre visible (se gatea por
   * `soloDev`/`soloMaster`).
   */
  seccion: string | null;
  /** Área de la pestaña (Cobranza: Resumen, Carteras, Actividad, Equipo y Asistente). */
  sub?: string;
  soloMaster?: boolean;
  /**
   * Fuera de la barra de pestañas (HU-UX-08, como `oculta` en el panel web): la
   * pantalla sigue abriéndose por su pestaña (push, Búsqueda) y se gatea por su
   * clave RBAC.
   */
  oculta?: boolean;
}

export interface EntradaMenuPanel {
  /** Clave estable (testID `cajon-item-<id>`). */
  id: string;
  label: string;
  icono: Icono;
  /** Pack del negocio: si no está habilitado, la entrada queda con candado. */
  pack?:
    "pack_cobranza" | "pack_commerce" | "pack_calendar" | "pack_subscriptions";
  soloMaster?: boolean;
  soloDev?: boolean;
  /** En orden: tocar la entrada abre la primera permitida. */
  pestanas: PestanaMenuPanel[];
}

export interface GrupoMenuPanel {
  id: string;
  label: string;
  icono: Icono;
  soloMaster?: boolean;
  soloDev?: boolean;
  entradas: EntradaMenuPanel[];
}

/**
 * Cobranza por jerarquía de datos (HU-UX-12): cinco áreas (`sub`) y, dentro de
 * cada una, sus secciones. Mismo árbol que el panel web. Clientes es hijo de la
 * cartera: va oculta (se abre desde Carteras, la búsqueda o un push) y conserva
 * su clave RBAC. Las claves de pestaña no cambian: los push siguen cayendo en
 * el área que contiene su pestaña.
 */
const COBRANZA: PestanaMenuPanel[] = localizedList(() => [
  {
    label: t("Overview"),
    modulo: "cobranza",
    pestana: "resumen",
    seccion: "pack_cobranza:resumen",
    sub: t("Overview"),
  },
  {
    label: t("Portfolios"),
    modulo: "cobranza",
    pestana: "carteras",
    seccion: "pack_cobranza:carteras",
    sub: t("Portfolios"),
  },
  {
    label: t("Customers"),
    modulo: "cobranza",
    pestana: "clientes",
    seccion: "pack_cobranza:clientes",
    sub: t("Portfolios"),
    oculta: true,
  },
  {
    label: t("Payments"),
    modulo: "cobranza",
    pestana: "pagos",
    seccion: "pack_cobranza:cobros",
    sub: t("Activity"),
  },
  {
    label: t("Promises"),
    modulo: "cobranza",
    pestana: "promesas",
    seccion: "pack_cobranza:promesas",
    sub: t("Activity"),
  },
  {
    label: t("Reports"),
    modulo: "cobranza",
    pestana: "reportes",
    seccion: "pack_cobranza:reportes",
    sub: t("Activity"),
  },
  {
    label: t("Collectors"),
    modulo: "cobranza",
    pestana: "gestores",
    seccion: "pack_cobranza:gestores",
    sub: t("Team"),
  },
  {
    label: t("Audit log"),
    modulo: "cobranza",
    pestana: "auditoria",
    seccion: "pack_cobranza:auditoria",
    sub: t("Team"),
  },
  {
    label: t("AI monitoring"),
    modulo: "cobranza",
    pestana: "monitoreo",
    seccion: "pack_cobranza:monitoreo",
    sub: t("Assistant"),
  },
  {
    label: t("Negotiation rules"),
    modulo: "cobranza",
    pestana: "reglas",
    seccion: "pack_cobranza:reglas",
    sub: t("Assistant"),
  },
]);

export const MENU_PANEL: GrupoMenuPanel[] = localizedList(() => [
  {
    id: "operacion",
    label: t("Operations"),
    icono: "dashboard",
    entradas: [
      {
        id: "resumen",
        label: t("Overview"),
        icono: "dashboard",
        pestanas: [
          { label: t("Overview"), modulo: "inicio", seccion: "dashboard" },
        ],
      },
      {
        id: "conversaciones",
        label: t("Conversations"),
        icono: "chat",
        pestanas: [
          {
            label: t("Conversations"),
            modulo: "conversaciones",
            pestana: "conversaciones",
            seccion: "conversations",
          },
          {
            label: t("Escalations"),
            modulo: "conversaciones",
            pestana: "escalaciones",
            seccion: "escalations",
          },
        ],
      },
      {
        id: "clientes",
        label: t("Customers"),
        icono: "people",
        pestanas: [
          {
            label: t("Customers"),
            modulo: "conversaciones",
            pestana: "leads",
            seccion: "leads",
          },
        ],
      },
    ],
  },
  {
    id: "asistente",
    label: t("Your assistant"),
    icono: "smart-toy",
    entradas: [
      {
        // Lista mínima y asistente de creación (HU-AOS-56); lo avanzado sigue en el panel web.
        id: "agentes",
        label: t("Agents"),
        icono: "smart-toy",
        pestanas: [
          { label: t("Agents"), modulo: "agentes", seccion: "settings" },
          {
            label: t("Test assistant"),
            modulo: "conversaciones",
            pestana: "playground",
            seccion: "connections",
          },
        ],
      },
      {
        // Plantillas, Producción y Requisitos de Meta viven dentro de la pestaña Conexiones de la app.
        id: "conexiones",
        label: t("Connections"),
        icono: "cable",
        pestanas: [
          {
            label: t("Connections"),
            modulo: "configuracion",
            pestana: "conexiones",
            seccion: "connections",
          },
          {
            label: t("Templates"),
            modulo: "configuracion",
            pestana: "conexiones",
            seccion: "connections",
          },
          {
            label: t("Production"),
            modulo: "configuracion",
            pestana: "conexiones",
            seccion: "connections",
          },
          {
            label: t("Meta requirements"),
            modulo: "configuracion",
            pestana: "conexiones",
            seccion: "connections",
          },
        ],
      },
    ],
  },
  {
    id: "negocio",
    label: t("Business"),
    icono: "business-center",
    entradas: [
      {
        id: "agenda",
        label: t("Scheduling"),
        icono: "event",
        pack: "pack_calendar",
        // HU-CAL-08: una sola vista con el calendario y un cajón de ajustes. Google
        // Calendar se administra en Conexiones.
        pestanas: [
          {
            label: t("Scheduling"),
            modulo: "calendario",
            pestana: "agenda",
            seccion: "pack_calendar:citas",
          },
        ],
      },
      {
        id: "ventas",
        label: t("Sales"),
        icono: "storefront",
        pack: "pack_commerce",
        pestanas: [
          {
            label: t("Overview"),
            modulo: "comercio",
            pestana: "resumen",
            seccion: "pack_commerce",
          },
          {
            label: t("Products"),
            modulo: "comercio",
            pestana: "productos",
            seccion: "pack_commerce",
          },
          {
            label: t("Categories"),
            modulo: "comercio",
            pestana: "categorias",
            seccion: "pack_commerce",
          },
          {
            label: t("Promotions"),
            modulo: "comercio",
            pestana: "promociones",
            seccion: "pack_commerce",
          },
          {
            label: t("Orders"),
            modulo: "comercio",
            pestana: "pedidos",
            seccion: "pack_commerce",
          },
        ],
      },
      {
        id: "cobranza",
        label: t("Collections"),
        icono: "payments",
        pack: "pack_cobranza",
        pestanas: COBRANZA,
      },
      {
        id: "suscripciones",
        label: t("Subscriptions"),
        icono: "autorenew",
        pack: "pack_subscriptions",
        pestanas: [
          {
            label: t("Overview"),
            modulo: "suscripciones",
            pestana: "resumen",
            seccion: "pack_subscriptions:suscripciones",
          },
          {
            label: t("Subscriptions"),
            modulo: "suscripciones",
            pestana: "suscripciones",
            seccion: "pack_subscriptions:suscripciones",
          },
          {
            label: t("Payments"),
            modulo: "suscripciones",
            pestana: "pagos",
            seccion: "pack_subscriptions:suscripciones",
          },
        ],
      },
    ],
  },
  {
    id: "cuenta",
    label: t("Account"),
    icono: "account-circle",
    entradas: [
      {
        id: "consumo",
        label: t("Usage & plan"),
        icono: "credit-card",
        pestanas: [
          {
            label: "Plan",
            modulo: "negocio",
            pestana: "plan",
            seccion: "plan",
          },
          // USD por modelo: solo el master (ADR-0210 §5, el negocio no ve qué modelo corre).
          {
            label: t("Costs"),
            modulo: "negocio",
            pestana: "costos",
            seccion: "costs",
            soloMaster: true,
          },
        ],
      },
      {
        id: "equipo",
        label: t("Team"),
        icono: "group",
        pestanas: [
          {
            label: t("Collaborators"),
            modulo: "configuracion",
            pestana: "colaboradores",
            seccion: "collaborators",
          },
        ],
      },
      {
        // Dispositivos y alertas de acceso son del negocio, no de Cobranza (ADR-0174, HU-ACC-05).
        id: "seguridad",
        label: t("Security"),
        icono: "lock",
        pestanas: [
          {
            label: t("Devices"),
            modulo: "seguridad",
            pestana: "dispositivos",
            seccion: "devices",
          },
          {
            label: t("Access alerts"),
            modulo: "seguridad",
            pestana: "alertas",
            seccion: "access_alerts",
          },
        ],
      },
      {
        id: "configuracion",
        label: t("Settings"),
        icono: "settings",
        pestanas: [
          {
            label: "General",
            modulo: "configuracion",
            pestana: "ajustes",
            seccion: "settings",
          },
          {
            label: t("Skills"),
            modulo: "configuracion",
            pestana: "habilidades",
            seccion: "plugins",
          },
          {
            label: t("Failed messages"),
            modulo: "herramientas",
            pestana: "fallos",
            seccion: "settings",
          },
          // Solo de la app (el push es del dispositivo): no existe en el panel web.
          {
            label: t("Push notifications"),
            modulo: "configuracion",
            pestana: "notificaciones",
            seccion: "settings",
          },
        ],
      },
    ],
  },
  {
    id: "plataforma",
    label: t("Platform"),
    icono: "admin-panel-settings",
    soloMaster: true,
    entradas: [
      {
        id: "negocios",
        label: t("Businesses"),
        icono: "business",
        soloMaster: true,
        pestanas: [
          {
            label: t("Businesses"),
            modulo: "herramientas",
            pestana: "negocios",
            seccion: "tenants",
            soloMaster: true,
          },
        ],
      },
    ],
  },
  {
    id: "desarrollo",
    label: t("Development"),
    icono: "code",
    soloDev: true,
    entradas: [
      {
        id: "catalogo",
        label: t("UI catalog"),
        icono: "palette",
        soloDev: true,
        pestanas: [
          { label: t("UI catalog"), modulo: "catalogo", seccion: null },
        ],
      },
    ],
  },
]);

/** El catálogo del kit solo se registra en builds de desarrollo (`__DEV__`). */
export function catalogoDisponible(): boolean {
  return __DEV__;
}

export interface OpcionesMenu {
  /** Fuerza (o apaga) las entradas de desarrollo; por defecto `catalogoDisponible()`. */
  dev?: boolean;
  /** Packs habilitados en el negocio; un pack en `false` muestra su entrada con candado. */
  packs?: Record<string, boolean>;
}

function tieneAlgunPermiso(permisos: PermisosSeccion): boolean {
  return Object.values(permisos).some((v) => v != null);
}

function pestanaVisible(
  pestana: PestanaMenuPanel,
  permisos: PermisosSeccion,
  esMaster: boolean,
): boolean {
  if (pestana.soloMaster && !esMaster) return false;
  if (pestana.seccion === null) return true;
  return puedeVerSeccion(permisos, pestana.seccion, esMaster);
}

export type EntradaVisible = EntradaMenuPanel & {
  /** Primera pestaña permitida: adonde lleva tocar la entrada. */
  destino: PestanaMenuPanel;
  bloqueado: boolean;
};

export type GrupoVisible = Omit<GrupoMenuPanel, "entradas"> & {
  entradas: EntradaVisible[];
};

/**
 * Grupos con las entradas que el usuario puede ver: una entrada se ve si tiene
 * permiso en al menos una de sus pestañas, y solo conserva esas pestañas.
 */
export function gruposDeMenu(
  permisos: PermisosSeccion,
  esMaster: boolean,
  opciones: OpcionesMenu = {},
): GrupoVisible[] {
  const dev = opciones.dev ?? catalogoDisponible();
  return MENU_PANEL.flatMap((grupo) => {
    if (grupo.soloMaster && !esMaster) return [];
    if (grupo.soloDev && !dev) return [];
    const entradas = grupo.entradas.flatMap((entrada): EntradaVisible[] => {
      if (entrada.soloMaster && !esMaster) return [];
      if (entrada.soloDev && !dev) return [];
      const pestanas = entrada.pestanas.filter((p) =>
        pestanaVisible(p, permisos, esMaster),
      );
      if (pestanas.length === 0) return [];
      const bloqueado =
        Boolean(entrada.pack) && opciones.packs?.[entrada.pack!] === false;
      return [{ ...entrada, pestanas, destino: pestanas[0], bloqueado }];
    });
    if (entradas.length === 0) return [];
    return [{ ...grupo, entradas }];
  });
}

export type PestanaVisible = PestanaMenuPanel & {
  entrada: string;
  grupo: string;
  bloqueado: boolean;
};

/** Pestañas visibles de todas las entradas, planas (lógica pura, testeable). */
export function seccionesDeMenu(
  permisos: PermisosSeccion,
  esMaster: boolean,
  opciones: OpcionesMenu = {},
): PestanaVisible[] {
  return gruposDeMenu(permisos, esMaster, opciones).flatMap((g) =>
    g.entradas.flatMap((e) =>
      e.pestanas.map((p) => ({
        ...p,
        entrada: e.id,
        grupo: g.label,
        bloqueado: e.bloqueado,
      })),
    ),
  );
}

/**
 * Módulos que el shell monta (una pantalla por módulo), en el orden fijo. La
 * Búsqueda no tiene entrada en el cajón (el panel web la tiene en la topbar):
 * se abre desde el header y basta cualquier permiso.
 */
export function modulosVisibles(
  permisos: PermisosSeccion,
  esMaster: boolean,
  opciones: OpcionesMenu = {},
): ModuloPanel[] {
  const presentes = new Set<ModuloPanel>(
    seccionesDeMenu(permisos, esMaster, opciones).map((p) => p.modulo),
  );
  if (esMaster || tieneAlgunPermiso(permisos)) presentes.add("busqueda");
  return ORDEN_MODULOS.filter((m) => presentes.has(m));
}

/** Destino exacto (módulo y pestaña) dentro de una entrada. */
export function entradaContiene(
  entrada: Pick<EntradaMenuPanel, "pestanas">,
  destino: { modulo: ModuloPanel; pestana?: string },
): boolean {
  return entrada.pestanas.some(
    (p) => p.modulo === destino.modulo && p.pestana === destino.pestana,
  );
}

/** Destino del shell: módulo, pestaña interna y, si se sabe, la entrada del cajón. */
export interface DestinoMenu {
  modulo: ModuloPanel;
  pestana?: string;
  /** `id` de la entrada por la que se llegó; manda sobre el módulo y la pestaña. */
  entrada?: string;
  /** Sección del cajón de ajustes de Agenda que se abre al llegar (HU-CAL-08). */
  ajustes?: string;
  /** Id del cliente cuya ficha se abre sobre la lista de Clientes (HU-CRM-20). */
  cliente?: string;
  /** Id del pedido cuyo detalle se abre sobre la lista de Ventas. */
  pedido?: string;
  /** Filtro `clave:valor` con el que abrir la lista de Clientes (HU-CRM-22). */
  filtro?: string;
}

/**
 * Entrada visible a la que pertenece un destino: la de `entrada` si viene; si
 * no, la que contiene el módulo y la pestaña exactos (push, Búsqueda); sin
 * pestaña (o sin coincidencia), la primera visible con una pestaña del módulo.
 */
export function entradaDeDestino(
  permisos: PermisosSeccion,
  esMaster: boolean,
  destino: DestinoMenu,
  opciones: OpcionesMenu = {},
): EntradaVisible | null {
  const entradas = gruposDeMenu(permisos, esMaster, opciones).flatMap(
    (g) => g.entradas,
  );
  return (
    (destino.entrada
      ? entradas.find((e) => e.id === destino.entrada)
      : undefined) ??
    entradas.find((e) => entradaContiene(e, destino)) ??
    entradas.find((e) => e.pestanas.some((p) => p.modulo === destino.modulo)) ??
    null
  );
}

/**
 * Pestañas de una entrada para las pantallas (`EntradaPestanas`): solo las que
 * apuntan a una pestaña interna y sin repetir (las cuatro de Conexiones viven
 * en la misma pestaña de Configuración).
 */
export function pestanasDeEntrada(
  entrada: Pick<EntradaMenuPanel, "id" | "pestanas">,
): EntradaPestanas {
  const vistas = new Set<string>();
  const pestanas = entrada.pestanas.flatMap((p) => {
    if (!p.pestana) return [];
    const clave = `${p.modulo}/${p.pestana}`;
    if (vistas.has(clave)) return [];
    vistas.add(clave);
    return [
      {
        tab: p.modulo,
        pestana: p.pestana,
        label: p.label,
        ...(p.sub ? { sub: p.sub } : {}),
        ...(p.oculta ? { oculta: true } : {}),
      },
    ];
  });
  return { id: entrada.id, pestanas };
}

/**
 * Título del header para un destino: el nombre de la entrada del cajón por la
 * que se llegó (o la que lo contiene); sin entrada (p. ej. back del sistema,
 * sin pestaña), el del módulo.
 */
export function tituloDeDestino(destino: DestinoMenu): string {
  for (const grupo of MENU_PANEL) {
    const entrada = destino.entrada
      ? grupo.entradas.find((e) => e.id === destino.entrada)
      : grupo.entradas.find((e) => entradaContiene(e, destino));
    if (entrada) return entrada.label;
  }
  return MODULOS_PANEL[destino.modulo].label;
}
