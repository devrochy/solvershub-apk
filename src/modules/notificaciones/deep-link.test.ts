import { destinoDeNotificacion, destinoDePush, tabDelPanelParaPush } from "./deep-link";

describe("tabDelPanelParaPush (HU-APP-05, deep link en el panel)", () => {
  it("una escalación lleva a Conversaciones", () => {
    expect(tabDelPanelParaPush({ type: "core.escalation", conversationId: "c-1" })).toBe(
      "conversaciones",
    );
  });

  it("la actividad de campo del gestor lleva a Cobranza", () => {
    expect(tabDelPanelParaPush({ type: "cobranza.sync" })).toBe("cobranza");
  });

  it("los avisos de consumo del crédito llevan a Plan y consumo (HU-BILL-27)", () => {
    expect(tabDelPanelParaPush({ type: "core.credit_threshold", threshold: "80" })).toBe("negocio");
  });

  it("un tipo desconocido o sin datos no navega", () => {
    expect(tabDelPanelParaPush({ type: "otro" })).toBeNull();
    expect(tabDelPanelParaPush(undefined)).toBeNull();
  });
});

describe("destinoDeNotificacion / destinoDePush (ADR-0167)", () => {
  const { destinoDeNotificacion, destinoDePush } = jest.requireActual("./deep-link") as typeof import("./deep-link");
  const t = (entity: string, section: string | null = null) => ({ entity, id: "x", section });

  it("traduce el destino neutro a módulo y pestaña del panel", () => {
    expect(destinoDeNotificacion(t("conversacion", "escalations"))).toEqual({ tab: "conversaciones", pestana: "escalaciones" });
    expect(destinoDeNotificacion(t("lead"))).toEqual({ tab: "conversaciones", pestana: "leads" });
    expect(destinoDeNotificacion(t("pedido"))).toEqual({ tab: "comercio", pestana: "pedidos", pedido: "x" });
    // El id de un aviso de pago es el de la transacción: no abre ningún pedido.
    expect(destinoDeNotificacion(t("pago"))).toEqual({ tab: "comercio", pestana: "pedidos" });
    expect(destinoDeNotificacion(t("cita"))).toEqual({ tab: "calendario", pestana: "semana" });
    expect(destinoDeNotificacion(t("conexion"))).toEqual({ tab: "configuracion", pestana: "conexiones" });
  });

  it("un aviso de cliente abre su ficha (HU-CRM-20)", () => {
    expect(destinoDeNotificacion({ entity: "cliente", id: "cli-1", section: "leads" })).toEqual({
      tab: "conversaciones",
      pestana: "leads",
      cliente: "cli-1",
    });
  });

  it("un aviso de cliente sin id, o uno de lead (su id es el del lead), abre la lista", () => {
    expect(destinoDeNotificacion({ entity: "cliente", id: "", section: "leads" })).toEqual({
      tab: "conversaciones",
      pestana: "leads",
    });
    expect(destinoDeNotificacion({ entity: "lead", id: "lead-9", section: "leads" })).toEqual({
      tab: "conversaciones",
      pestana: "leads",
    });
  });

  it("el push de cliente lleva a la ficha, también el que abre la app cerrada", () => {
    expect(destinoDePush({ target: { entity: "cliente", id: "cli-1", section: "leads" } })).toEqual({
      tab: "conversaciones",
      pestana: "leads",
      cliente: "cli-1",
    });
  });

  it("el resumen de Ventas abre Clientes ya filtrada, también el push (HU-CRM-22)", () => {
    const resumen = { entity: "lead", id: null, section: "leads", filtro: "seguimiento:vencidos" };
    const esperado = { tab: "conversaciones", pestana: "leads", filtro: "seguimiento:vencidos" };
    expect(destinoDeNotificacion(resumen)).toEqual(esperado);
    expect(destinoDePush({ target: resumen })).toEqual(esperado);
  });

  it("un filtro que no es `clave:valor` simple se ignora y abre la lista sin filtrar", () => {
    for (const filtro of ["x&y=1", "seguimiento", "A:b", ""]) {
      expect(destinoDeNotificacion({ entity: "lead", id: null, section: "leads", filtro })).toEqual({
        tab: "conversaciones",
        pestana: "leads",
      });
    }
  });

  it("una entidad sin pantalla en la app no navega", () => {
    expect(destinoDeNotificacion(t("desconocida"))).toBeNull();
    expect(destinoDeNotificacion(null)).toBeNull();
  });

  it("el push prefiere el target neutro y cae al type legado", () => {
    expect(destinoDePush({ target: t("pedido") })).toEqual({ tab: "comercio", pestana: "pedidos", pedido: "x" });
    expect(destinoDePush({ type: "core.escalation" })).toEqual({ tab: "conversaciones" });
    expect(destinoDePush({ type: "core.credit_threshold", threshold: "colchon" })).toEqual({ tab: "negocio" });
    expect(destinoDePush({ type: "otro" })).toBeNull();
    expect(destinoDePush(undefined)).toBeNull();
  });
});

describe("aviso de un reporte decidido (SPEC-54, HU-FB-07)", () => {
  it("abre el detalle del reporte; sin id, «Mis reportes»", () => {
    expect(destinoDeNotificacion({ entity: "feedback_reporte", id: "r-1" } as never)).toEqual({ tab: "feedback", reporte: "r-1" });
    expect(destinoDeNotificacion({ entity: "feedback_reporte", id: null } as never)).toEqual({ tab: "feedback" });
  });
});

describe("avisos del programa de referidos (SPEC-55, HU-REF-15)", () => {
  it("referido_calificado y referido_otorgado abren la pantalla de Referidos", () => {
    expect(destinoDeNotificacion({ entity: "referido", id: "ref-1", section: null })).toEqual({ tab: "referidos" });
    expect(destinoDePush({ type: "core.referido_otorgado", target: { entity: "referido", id: "ref-1", section: null } } as never)).toEqual({ tab: "referidos" });
  });

  it("el regalo de bienvenida y el aviso de anulación no traen destino: no navegan ni rompen", () => {
    expect(destinoDeNotificacion(null)).toBeNull();
    expect(destinoDePush({ type: "core.regalo_de_bienvenida" } as never)).toBeNull();
    expect(destinoDePush({ type: "core.referido_anulado" } as never)).toBeNull();
  });

  it("una entidad que la app no conoce solo se marca leída", () => {
    expect(destinoDeNotificacion({ entity: "algo_nuevo", id: "x", section: null })).toBeNull();
  });
});
