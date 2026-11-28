import { fireEvent, render, screen } from "@testing-library/react-native";
import { CentroSheet } from "./CentroSheet";
import { CATEGORIAS, type NotificacionItem } from "./tipos";
import type { EstadoCentro } from "./use-centro";

const item = (over: Partial<NotificacionItem>): NotificacionItem =>
  ({
    id: "n1",
    title: "Cliente esperando",
    body: "Ana pidió hablar con una persona",
    category: "conversaciones",
    severity: "critical",
    read: false,
    created_at: new Date().toISOString(),
    target: { entity: "conversacion", id: "c1", section: "escalations" },
    data: {},
    ...over,
  }) as NotificacionItem;

function estado(over: Partial<EstadoCentro> = {}): EstadoCentro {
  return {
    noLeidas: 1,
    items: [item({})],
    siguiente: null,
    cargando: false,
    conocidas: new Set(["n1"]),
    ahora: new Date(),
    fallo: false,
    pestana: "todas",
    setPestana: jest.fn(),
    categoria: null,
    setCategoria: jest.fn(),
    categorias: CATEGORIAS,
    preferencias: null,
    cargarPreferencias: jest.fn(),
    cargarMas: jest.fn(),
    recargar: jest.fn(),
    refrescarContador: jest.fn(),
    marcarLeida: jest.fn(),
    marcarTodas: jest.fn(),
    archivar: jest.fn(),
    guardarPushApagado: jest.fn(),
    silenciar: jest.fn(),
    ...over,
  } as unknown as EstadoCentro;
}

describe("CentroSheet (ADR-0167)", () => {
  it("lista las notificaciones con su categoría y abre la tocada", async () => {
    const onAbrir = jest.fn();
    await render(<CentroSheet visible onClose={jest.fn()} n={estado()} onAbrirNotificacion={onAbrir} />);
    expect(screen.getByText("Cliente esperando")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^No leída\. Cliente esperando/ }));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "n1" }));
  });

  it("pinta los avisos de crédito (HU-BILL-20/27) con su título, texto y severidad", async () => {
    const aviso = item({
      id: "n2",
      event_key: "core.credit_100",
      title: "Usaste todo el crédito del mes",
      body: "Tu negocio consumió todo el crédito de este ciclo.",
      category: "sistema",
      severity: "critical",
      target: null,
      data: { type: "core.credit_threshold", threshold: "100" },
    });
    const onAbrir = jest.fn();
    await render(
      <CentroSheet visible onClose={jest.fn()} n={estado({ items: [aviso], conocidas: new Set(["n2"]) })} onAbrirNotificacion={onAbrir} />,
    );
    expect(screen.getByText("Usaste todo el crédito del mes")).toBeTruthy();
    expect(screen.getByText("Tu negocio consumió todo el crédito de este ciclo.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^No leída\. Usaste todo el crédito del mes\. Sistema\..*Urgente$/ }));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "n2" }));
  });

  it("pinta los avisos de referidos (SPEC-55) con su texto, sin romper si el tipo es nuevo", async () => {
    const avisos = [
      item({ id: "n3", event_key: "core.referido_calificado", title: "Tu referido ya calificó", body: "Un negocio que referiste hizo su primer pago. Tu regalo se libera en unos 15 días.", category: "cobros", severity: "success", target: { entity: "referido", id: "ref-1", section: null } }),
      item({ id: "n4", event_key: "core.referido_otorgado", title: "Recibiste tu regalo por referir", body: "Acreditamos 7.000 créditos de regalo a tu negocio.", category: "cobros", severity: "success", target: { entity: "referido", id: "ref-1", section: null } }),
      item({ id: "n5", event_key: "core.regalo_de_bienvenida", title: "Recibiste un regalo de bienvenida", body: "Tu negocio llegó recomendado y recibió 3.000 créditos de regalo.", category: "cobros", severity: "success", target: null }),
      item({ id: "n6", event_key: "core.referido_anulado", title: "Un referido se anuló", body: "El regalo de ese referido no se entregará.", category: "categoria_nueva" as never, severity: "severidad_nueva" as never, target: { entity: "entidad_nueva", id: null, section: null } }),
    ];
    const onAbrir = jest.fn();
    await render(
      <CentroSheet visible onClose={jest.fn()} n={estado({ items: avisos, conocidas: new Set(avisos.map((a) => a.id)) })} onAbrirNotificacion={onAbrir} />,
    );
    for (const a of avisos) {
      expect(screen.getByText(a.title)).toBeTruthy();
      expect(screen.getByText(a.body as string)).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole("button", { name: /^No leída\. Tu referido ya calificó\. Cobros\./ }));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "n3" }));
    // Categoría y severidad desconocidas caen a «Sistema» / información, sin excepción.
    expect(screen.getByRole("button", { name: /^No leída\. Un referido se anuló\. Sistema\./ })).toBeTruthy();
  });

  it("sin notificaciones muestra un estado vacío con acción", async () => {
    await render(
      <CentroSheet visible onClose={jest.fn()} n={estado({ items: [], noLeidas: 0 })} onAbrirNotificacion={jest.fn()} />,
    );
    expect(screen.getByText("Aún no hay notificaciones")).toBeTruthy();
  });

  it("solo muestra los filtros de las categorías con agente", async () => {
    await render(
      <CentroSheet
        visible
        onClose={jest.fn()}
        n={estado({ categorias: ["conversaciones", "sistema"] })}
        onAbrirNotificacion={jest.fn()}
      />,
    );
    expect(screen.getByText("Conversaciones")).toBeTruthy();
    expect(screen.getByText("Sistema")).toBeTruthy();
    expect(screen.queryByText("Ventas")).toBeNull();
    expect(screen.queryByText("Cobros")).toBeNull();
    expect(screen.queryByText("Agenda")).toBeNull();
  });

  it("marcar todas y archivar llaman al estado", async () => {
    const n = estado();
    await render(<CentroSheet visible onClose={jest.fn()} n={n} onAbrirNotificacion={jest.fn()} />);
    await fireEvent.press(screen.getByTestId("marcar-todas"));
    expect(n.marcarTodas).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("archivar-n1"));
    expect(n.archivar).toHaveBeenCalledWith("n1");
  });

  it("cambia de pestaña y abre las preferencias", async () => {
    const n = estado();
    await render(<CentroSheet visible onClose={jest.fn()} n={n} onAbrirNotificacion={jest.fn()} />);
    await fireEvent.press(screen.getByTestId("pestana-no_leidas"));
    expect(n.setPestana).toHaveBeenCalledWith("no_leidas");
    await fireEvent.press(screen.getByTestId("abrir-preferencias"));
    expect(n.cargarPreferencias).toHaveBeenCalled();
    expect(screen.getByText("Preferencias")).toBeTruthy();
  });

  it("el texto del silencio no repite el punto final (\"a. m..\")", async () => {
    const ahora = new Date("2026-10-26T14:00:00Z");
    const hasta = new Date("2026-10-26T15:00:00Z").toISOString();
    const n = estado({
      ahora,
      preferencias: { categories: ["cobros"], push_off_categories: [], muted_until: hasta },
    } as never);
    await render(<CentroSheet visible onClose={jest.fn()} n={n} onAbrirNotificacion={jest.fn()} />);
    await fireEvent.press(screen.getByTestId("abrir-preferencias"));
    const texto = screen.getByText(/^Silenciados hasta /).props.children as string;
    expect(texto.endsWith(".")).toBe(true);
    expect(texto.endsWith("..")).toBe(false);
  });
});
