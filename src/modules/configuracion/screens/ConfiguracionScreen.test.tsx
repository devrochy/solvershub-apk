jest.mock("expo-secure-store");
jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));
jest.mock("@core/session/admin-session-context", () => ({
  useAdminSession: () => ({
    sesion: {
      token: "t",
      role: "owner",
      permissions: { connections: "write", collaborators: "write" },
      tenantId: "tenant-1",
    },
    loading: false,
  }),
}));
jest.mock("@data/ajustes", () => ({
  CLAVE_PUSH_HABILITADO: "push_habilitado",
  leerAjuste: jest.fn(() => Promise.resolve("1")),
  guardarAjuste: jest.fn(() => Promise.resolve()),
}));

import { Linking } from "react-native";
import { apiRoot } from "@core/config";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import { guardarAjuste as mockGuardarAjuste } from "@data/ajustes";
import { suscribirNavegacion } from "@shared/navegacion-evento";
import { ConfiguracionScreen } from "./ConfiguracionScreen";
import catalogo from "../testing/catalogo.json";

const mockUseAdminApi = useAdminApi as jest.Mock;
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const cliente = { get: mockGet, post: mockPost, put: mockPut, patch: jest.fn(), del: jest.fn() };

describe("ConfiguracionScreen (HU-APP-12)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAdminApi.mockReturnValue(cliente);
    mockPost.mockResolvedValue(undefined);
    mockGet.mockImplementation((path: string) => {
      if (path === "/admin/collaborators") {
        return Promise.resolve([
          {
            id: "a-1",
            email: "vendedor@x.com",
            username: null,
            role: "colaborador",
            active: true,
            is_self: false,
            is_platform_master: false,
            permissions: [],
            links: [],
          },
        ]);
      }
      if (path === "/admin/invitations/outgoing") {
        return Promise.resolve([]);
      }
      if (path === "/admin/plugins") {
        return Promise.resolve([
          {
            id: "pack_cobranza",
            name: "pack_cobranza",
            version: "1.0",
            status: "active",
            error_message: null,
            has_config: true,
            enabled_for_tenant: true,
            tenant_health_error: null,
            display_name: "Cobranza",
            category: "vertical",
            description: "",
            required_connections: [],
          },
          {
            id: "pack_calendar",
            name: "pack_calendar",
            version: "1.0",
            status: "active",
            error_message: null,
            has_config: false,
            enabled_for_tenant: true,
            tenant_health_error: "Falló la conexión con Google",
            display_name: "Agenda",
            category: "vertical",
            description: "",
            required_connections: [],
          },
          {
            id: "pack_commerce",
            name: "pack_commerce",
            version: "1.0",
            status: "active",
            error_message: null,
            has_config: false,
            enabled_for_tenant: false,
            tenant_health_error: null,
            display_name: "Comercio",
            category: "vertical",
            description: "",
            required_connections: [],
          },
        ]);
      }
      if (path === "/admin/agents/a-core/posibles") {
        return Promise.resolve({
          type_key: "core",
          customer_data: [],
          transversal: [],
          specialty: {
            id: "core:recepcion",
            kind: "core",
            name: "Recepción del Coordinador",
            description: "Atiende cuando no hay especialistas.",
            tools: [{ name: "crear_lead", group: "crm", description: "", side_effect: "write", scopes: [], requires_confirmation_default: false }],
          },
        });
      }
      // HU-AOS-95: Principal la atiende solo el Coordinador; la de WhatsApp Web ya tiene un especialista.
      if (path.startsWith("/admin/connections/console")) {
        const agente = (rol: string) => ({ instance_id: `i-${rol}`, agent_id: `a-${rol}`, key: rol, name: rol, role: rol, is_default: false, enabled: true, priority: 100, release_version: 1, latest_version: 1 });
        return Promise.resolve({
          items: [
            { id: "cx-1", conversational: true, coordinator: agente("core"), agents: [] },
            { id: "waweb-1", conversational: true, coordinator: agente("core"), agents: [agente("specialist")] },
            { id: "web-1", type_id: "webchat", channel: "web", label: "Chat web", external_id: "clave-widget", active: true, is_primary: false, created_at: null, conversational: true, coordinator: agente("core"), agents: [] },
          ],
        });
      }
      if (path === "/admin/connections") {
        return Promise.resolve({
          items: [
            {
              id: "cx-1",
              kind: "whatsapp",
              type_id: "meta",
              origin: "manual",
              channel: "whatsapp",
              label: "Principal",
              external_id: "123",
              active: true,
              is_primary: true,
              created_at: "2026-10-01T00:00:00Z",
              coexistence: false,
            },
            {
              id: "google-1",
              kind: "google_calendar",
              type_id: "google_calendar",
              origin: "oauth",
              channel: "",
              label: "Agenda de Ana",
              external_id: "ana@demo.test",
              active: true,
              is_primary: false,
              created_at: "2026-10-01T00:00:00Z",
              coexistence: false,
            },
            {
              id: "waweb-1",
              kind: "channel_connection",
              type_id: "whatsapp_waweb",
              origin: "Manual",
              channel: "whatsapp",
              label: "WhatsApp (vínculo por QR)",
              external_id: "waweb:tenant",
              active: true,
              is_primary: false,
              created_at: "2026-10-01T00:00:00Z",
              coexistence: false,
              display_name: "Ana",
              display_phone_number: "573005550103",
            },
          ],
          webhook_url: "https://x/webhooks",
        });
      }
      // SPEC-37: el catálogo real del dueño (volcado del backend) y las palabras de baja.
      if (path === "/admin/settings/catalog") return Promise.resolve(catalogo);
      if (path === "/admin/settings/bajas") {
        return Promise.resolve({ palabras: [], por_defecto: ["baja", "stop"], usa_por_defecto: true });
      }
      if (path === "/admin/settings") {
        return Promise.resolve({
          identity: {
            assistant_name: "Ana",
            auto_escalate_after_turns: 0,
            available_guardrails: [],
            bot_paused: false,
            brand_voice: "",
            brand_voice_warning: false,
            business_description: "Tienda de ropa",
            business_ranges: [],
            out_of_hours_default_message: "Estamos fuera de horario.",
            business_tz: "America/Bogota",
            currency: "COP",
            debounce_mode: "natural",
            difficulty_long_message_threshold: 400,
            difficulty_score_threshold: 3,
            difficulty_turnos_sin_resolver_threshold: 3,
            disabled_guardrails: [],
            escalation_keywords: [],
            guardrail_fail_action: "escalate",
            guardrail_max_retries: 2,
            out_of_hours_message: "",
            persona_emojis: "none",
            persona_forbidden: [],
            persona_max_length: 0,
            persona_tone: "neutral",
            persona_warmth: 3,
            split_style: "un_mensaje",
            timezone: "America/Bogota",
            tono: "formal",
          },
          brain: {
            model_fallback: null,
            model_primary: "gpt-4o-mini",
            model_router: null,
            model_temperature: 0.3,
            policy_budget: 0.5,
            policy_max_tool_calls: 10,
          },
          memory: { rag_min_score: 0.6, rag_top_k: 5, short_term_turns: 12 },
          skills: [],
        });
      }
      if (path === "/admin/meta/checklist/requirements") {
        return Promise.resolve({
          steps: [
            {
              key: "wa-number",
              label: "Número de WhatsApp verificado",
              link: "https://x",
              done: false,
              notes: "",
            },
          ],
          checks: [{ key: "webhook", ok: true, detail: "responde" }],
          meta_configured: true,
        });
      }
      if (path === "/admin/meta/checklist/production") {
        return Promise.resolve({
          steps: [
            { key: "rls", label: "RLS forzado", link: "https://x", done: true, notes: "ok" },
          ],
          checks: [],
          meta_configured: true,
        });
      }
      if (String(path).includes("/templates")) {
        return Promise.resolve({ templates: [], sync_error: null, at_limit: false });
      }
      return Promise.reject(new Error("no mockeado"));
    });
  });

  it("las habilidades no tienen interruptor: tocar una no la activa ni la desactiva (HU-AOS-91)", async () => {
    const { getByTestId, getByText, queryByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-habilidades")).toBeTruthy());

    await fireEvent.press(getByTestId("config-habilidades"));
    expect(getByText("Cobranza")).toBeTruthy();
    expect(getByText("en uso")).toBeTruthy();
    expect(queryByTestId("habilidad-pack_cobranza-reintentar")).toBeNull();
    expect(queryByTestId("habilidad-pack_cobranza-ayuda")).toBeNull();
    expect(mockPost).not.toHaveBeenCalledWith(
      expect.stringContaining("/admin/plugins/"),
      expect.anything(),
    );
  });

  it("una habilidad sin instalar explica que se instala en el agente y enlaza a Agentes", async () => {
    const oyente = jest.fn();
    const desuscribir = suscribirNavegacion(oyente);
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-habilidades")).toBeTruthy());

    await fireEvent.press(getByTestId("config-habilidades"));
    expect(getByText("sin instalar")).toBeTruthy();
    expect(getByTestId("habilidad-pack_commerce-ayuda")).toBeTruthy();
    await fireEvent.press(getByTestId("habilidad-pack_commerce-agentes"));
    expect(oyente).toHaveBeenCalledWith({ tab: "agentes" });
    desuscribir();
  });

  it("reintenta una habilidad con error de salud", async () => {
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-habilidades")).toBeTruthy());

    await fireEvent.press(getByTestId("config-habilidades"));
    expect(getByText("Falló la conexión con Google")).toBeTruthy();
    await fireEvent.press(getByTestId("habilidad-pack_calendar-reintentar"));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/admin/plugins/pack_calendar/action", {
        action: "retry",
      }),
    );
  });

  it("lista conexiones con su estado", async () => {
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    expect(getByText("Principal · principal")).toBeTruthy();
  });

  it("una conexión sin especialistas dice que atiende el Coordinador y lleva a crear un agente (HU-AOS-95)", async () => {
    const destinos: unknown[] = [];
    const baja = suscribirNavegacion((d) => destinos.push(d));
    const { getByTestId, queryByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());
    await fireEvent.press(getByTestId("config-conexiones"));

    await waitFor(() => expect(getByTestId("conexion-cx-1-coordinador")).toBeTruthy());
    expect(queryByTestId("conexion-waweb-1-coordinador")).toBeNull();
    await fireEvent.press(getByTestId("conexion-cx-1-crear-agente"));
    expect(destinos).toContainEqual({ tab: "agentes" });
    baja();
  });

  it("el chat web sale en Conexiones con el Coordinador y sus habilidades en solo lectura (HU-AOS-95)", async () => {
    const { getByTestId, queryByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());
    await fireEvent.press(getByTestId("config-conexiones"));

    await waitFor(() => expect(getByTestId("conexion-web-1")).toHaveTextContent(/Chat web/));
    expect(queryByText(/clave-widget/)).toBeNull();
    expect(getByTestId("conexion-web-1-coordinador")).toBeTruthy();
    expect(getByTestId("conexion-web-1-crear-agente")).toBeTruthy();
    await waitFor(() => expect(getByTestId("conexion-web-1-habilidades")).toHaveTextContent(/Recepción del Coordinador.*crear_lead/));
    // No abre las plantillas de WhatsApp.
    await fireEvent.press(getByTestId("conexion-web-1"));
    expect(mockGet.mock.calls.some(([ruta]) => String(ruta).includes("web-1/templates"))).toBe(false);
  });

  it("si no cargan las habilidades del Coordinador, la conexión y la acción siguen", async () => {
    const base = mockGet.getMockImplementation()!;
    mockGet.mockImplementation((path: string) =>
      path.endsWith("/posibles") ? Promise.reject(new Error("403")) : base(path),
    );
    const { getByTestId, queryByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());
    await fireEvent.press(getByTestId("config-conexiones"));
    await waitFor(() => expect(getByTestId("conexion-web-1-crear-agente")).toBeTruthy());
    expect(queryByTestId("conexion-web-1-habilidades")).toBeNull();
  });

  it("las conexiones que se pueden restringir llevan «Acceso» y lo abren con su lista (HU-PERS-04)", async () => {
    const base = mockGet.getMockImplementation()!;
    mockGet.mockImplementation((path: string) =>
      path === "/admin/connections/waweb-1/access"
        ? Promise.resolve({ acceso: "publico", contactos: [], restringible: true })
        : base(path),
    );
    const { getByTestId, queryByTestId, findByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());
    await fireEvent.press(getByTestId("config-conexiones"));

    await waitFor(() => expect(getByTestId("conexion-waweb-1-acceso")).toBeTruthy());
    // Una conexión que no es de clientes (Google Calendar) no lleva «Acceso».
    expect(queryByTestId("conexion-google-1-acceso")).toBeNull();
    await fireEvent.press(getByTestId("conexion-waweb-1-acceso"));
    // La sesión de la prueba no es la del propietario: ve el modo pero no el botón para cambiarlo.
    expect(String((await findByTestId("acceso-modo")).props.children)).toMatch(/Público/);
    expect(queryByTestId("acceso-cambiar")).toBeNull();
    expect(mockGet).toHaveBeenCalledWith("/admin/connections/waweb-1/access");
  });

  it("muestra el nombre y el número del WhatsApp Web vinculado", async () => {
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    expect(getByText("whatsapp · Ana · +573005550103")).toBeTruthy();
  });

  it("alterna el opt-out de push (HU-APP-21)", async () => {
    const { getByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-notificaciones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-notificaciones"));
    await waitFor(() => expect(getByTestId("push-toggle")).toBeTruthy());

    await fireEvent(getByTestId("push-toggle"), "valueChange", false);
    await waitFor(() => expect(mockGuardarAjuste).toHaveBeenCalledWith("push_habilitado", "0"));
  });

  it("muestra Google Calendar en Conexiones y abre el panel (HU-CAL-08)", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());
    await fireEvent.press(getByTestId("config-conexiones"));

    await waitFor(() => expect(getByTestId("google-calendar")).toBeTruthy());
    expect(getByText("Agenda de Ana")).toBeTruthy();
    await fireEvent.press(getByTestId("google-conectar"));
    expect(abrir).toHaveBeenCalledWith(`${apiRoot()}/calendar?ajustes=agendas&tenant=tenant-1`);
    abrir.mockRestore();
  });

  it("abre plantillas de una conexión y sincroniza (HU-APP-21)", async () => {
    const { getByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    await waitFor(() => expect(getByTestId("conexion-cx-1")).toBeTruthy());

    await fireEvent.press(getByTestId("conexion-cx-1"));
    await waitFor(() => expect(getByTestId("plantillas-sync")).toBeTruthy());

    await fireEvent.press(getByTestId("plantillas-sync"));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/admin/meta/connections/cx-1/templates/sync"),
    );
  });

  it("carga y guarda la identidad del agente (cierre de réplica)", async () => {
    mockPut.mockResolvedValue(undefined);
    const { getByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-ajustes")).toBeTruthy());

    await fireEvent.press(getByTestId("config-ajustes"));
    await waitFor(() => expect(getByTestId("ajustes-assistant_name")).toBeTruthy());
    expect(getByTestId("ajustes-assistant_name").props.value).toBe("Ana");

    await fireEvent.changeText(getByTestId("ajustes-assistant_name"), "Ana María");
    await fireEvent.press(getByTestId("ajustes-guardar"));

    await waitFor(() =>
      expect(mockPut).toHaveBeenCalledWith(
        "/admin/settings/identity",
        expect.objectContaining({ assistant_name: "Ana María" }),
      ),
    );
    await waitFor(() => expect(getByTestId("ajustes-mensaje")).toBeTruthy());
    // La confirmación va junto al botón (abajo del formulario), no arriba fuera de pantalla.
    expect(within(getByTestId("ajustes-pie")).getByTestId("ajustes-mensaje")).toBeTruthy();
  });

  it("muestra y guarda los requisitos de Meta (cierre de réplica)", async () => {
    mockPost.mockResolvedValue(undefined);
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    await fireEvent.press(getByTestId("subconex-meta"));
    await waitFor(() => expect(getByText("Número de WhatsApp verificado")).toBeTruthy());
    expect(getByText(/0 de 1 pasos completados/)).toBeTruthy();

    await fireEvent(getByTestId("checklist-toggle-wa-number"), "valueChange", true);
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/admin/meta/checklist/step", {
        step_key: "wa-number",
        done: true,
        notes: "",
      }),
    );
  });

  it("ejecuta las comprobaciones de producción de Meta (cierre de réplica)", async () => {
    mockPost.mockResolvedValue([{ key: "rls", ok: true, detail: "ok" }]);
    const { getByTestId } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    await fireEvent.press(getByTestId("subconex-meta"));
    await waitFor(() => expect(getByTestId("checklist-sub-production")).toBeTruthy());

    await fireEvent.press(getByTestId("checklist-sub-production"));
    await waitFor(() => expect(getByTestId("checklist-correr")).toBeTruthy());
    await fireEvent.press(getByTestId("checklist-correr"));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/admin/meta/checklist/production/run", {}),
    );
  });

  it("una comprobación no concluyente (ok=null) se muestra como info, no como fallo", async () => {
    mockPost.mockResolvedValue([
      { key: "rls_tests_pass", ok: null, detail: "Los tests corren en CI" },
      { key: "connections_health", ok: false, detail: "Sin conexiones" },
    ]);
    const { getByTestId, getByText } = await render(<ConfiguracionScreen />);
    await waitFor(() => expect(getByTestId("config-conexiones")).toBeTruthy());

    await fireEvent.press(getByTestId("config-conexiones"));
    await fireEvent.press(getByTestId("subconex-meta"));
    await waitFor(() => expect(getByTestId("checklist-sub-production")).toBeTruthy());
    await fireEvent.press(getByTestId("checklist-sub-production"));
    await waitFor(() => expect(getByTestId("checklist-correr")).toBeTruthy());
    await fireEvent.press(getByTestId("checklist-correr"));

    await waitFor(() => expect(getByTestId("check-estado-rls_tests_pass")).toBeTruthy());
    expect(getByTestId("check-estado-rls_tests_pass").props.children).toBe("info");
    expect(getByTestId("check-estado-connections_health").props.children).toBe("revisar");
    expect(getByText("Los tests corren en CI")).toBeTruthy();
  });

  it("abre en la pestaña pedida por el cajón del panel (HU-DS-11)", async () => {
    const { getByTestId } = await render(<ConfiguracionScreen pestanaInicial={{ pestana: "habilidades", n: 1 }} />);
    await waitFor(() => expect(getByTestId("config-habilidades")).toHaveStyle({ borderBottomWidth: 2 }));
  });
});
