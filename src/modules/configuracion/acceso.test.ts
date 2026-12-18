import {
  agregarContacto,
  avisoSinRestringir,
  cambiarAcceso,
  cargarAcceso,
  cargarRechazos,
  generarCodigo,
  haceCuanto,
  identificadorLegible,
  instruccionDeCodigo,
  mensajeErrorAcceso,
  modoDeAlta,
  nadiePuedeEscribir,
  puedeAdministrarAcceso,
  tieneAcceso,
  tipoDeAcceso,
  quitarContacto,
  vencimientoLegible,
} from "./acceso";

const CID = "6b3db189-5388-479c-9d32-7f4a30a273cf";

function cliente() {
  return { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), del: jest.fn() };
}

describe("acceso de una conexión (HU-PERS-04)", () => {
  describe("cómo se autoriza a una persona", () => {
    it("WhatsApp oficial y Twilio: escribiendo el número", () => {
      expect(modoDeAlta("whatsapp_meta")).toBe("numero");
      expect(modoDeAlta("whatsapp_twilio")).toBe("numero");
    });

    it("Telegram y WhatsApp por QR: con un código de vínculo", () => {
      expect(modoDeAlta("telegram")).toBe("codigo");
      expect(modoDeAlta("whatsapp_waweb")).toBe("codigo");
    });

    it("el chat web y las integraciones no se pueden restringir", () => {
      expect(modoDeAlta("webchat")).toBe("ninguno");
      expect(modoDeAlta("instagram_meta")).toBe("ninguno");
      expect(modoDeAlta("google_calendar")).toBe("ninguno");
    });

    it("el chat web explica por qué: quien escribe es un visitante anónimo", () => {
      expect(avisoSinRestringir("webchat")).toMatch(/visitante anónimo/);
      expect(avisoSinRestringir("instagram_meta")).toMatch(/no admite acceso restringido/);
    });
  });

  describe("qué filas llevan «Acceso»", () => {
    it("las que se pueden restringir y el chat web (para explicar por qué no)", () => {
      for (const t of ["whatsapp_meta", "whatsapp_waweb", "whatsapp_twilio", "telegram", "webchat"]) {
        expect(tieneAcceso(t)).toBe(true);
      }
      for (const t of ["instagram_meta", "messenger_meta", "google_calendar", "email_smtp", ""]) {
        expect(tieneAcceso(t)).toBe(false);
      }
    });

    it("una fila vieja de Meta sin type_id cuenta como WhatsApp oficial", () => {
      expect(tipoDeAcceso({ type_id: "telegram" })).toBe("telegram");
      expect(tipoDeAcceso({ type_id: null, meta_connection_id: "m1" })).toBe("whatsapp_meta");
      expect(tipoDeAcceso({ type_id: null, meta_connection_id: null })).toBe("");
    });
  });

  describe("textos para el dueño", () => {
    it("la instrucción del código cambia según el canal", () => {
      expect(instruccionDeCodigo("telegram")).toMatch(/bot en Telegram/);
      expect(instruccionDeCodigo("whatsapp_waweb")).toMatch(/número conectado/);
    });

    it("el vencimiento va en minutos, mínimo uno", () => {
      expect(vencimientoLegible(600)).toBe("Vence en 10 minutos");
      expect(vencimientoLegible(60)).toBe("Vence en 1 minuto");
      expect(vencimientoLegible(5)).toBe("Vence en 1 minuto");
    });

    it("el identificador sale legible: celular colombiano, LID sin número o id de Telegram", () => {
      expect(identificadorLegible("whatsapp", "whatsapp:+573001234567")).toBe("+57 300 123 4567");
      expect(identificadorLegible("whatsapp", "whatsapp:+5491155550000")).toBe("+5491155550000");
      expect(identificadorLegible("whatsapp", "whatsapp:123456@lid")).toBe("Cuenta de WhatsApp sin número visible");
      expect(identificadorLegible("telegram", "998877")).toBe("Telegram · id 998877");
    });

    it("la hora de un rechazo va en palabras: ahora, minutos, horas, ayer y días", () => {
      const ahora = new Date("2026-12-15T12:00:00Z");
      expect(haceCuanto("2026-12-15T11:59:50Z", ahora)).toBe("ahora");
      expect(haceCuanto("2026-12-15T11:30:00Z", ahora)).toBe("hace 30 min");
      expect(haceCuanto("2026-12-15T09:00:00Z", ahora)).toBe("hace 3 h");
      expect(haceCuanto("2026-12-14T09:00:00Z", ahora)).toBe("ayer");
      expect(haceCuanto("2026-12-10T12:00:00Z", ahora)).toBe("hace 5 días");
    });

    it("traduce los códigos de la API y cae al texto original si no los conoce", () => {
      expect(mensajeErrorAcceso("contacto_duplicado", "x")).toMatch(/ya está autorizado/);
      expect(mensajeErrorAcceso("numero_invalido", "x")).toMatch(/indicativo/);
      expect(mensajeErrorAcceso("personal_en_conexion_publica", "x")).toMatch(/asistente personal/);
      expect(mensajeErrorAcceso("otro_codigo", "texto de la API")).toBe("texto de la API");
      expect(mensajeErrorAcceso(undefined, "texto de la API")).toBe("texto de la API");
    });
  });

  describe("reglas", () => {
    it("restringida sin contactos no atiende a nadie y hay que decirlo", () => {
      expect(nadiePuedeEscribir("restringido", [])).toBe(true);
      expect(nadiePuedeEscribir("restringido", [{ id: "k", canal: "whatsapp", external_id: "whatsapp:+573001234567" }])).toBe(false);
      expect(nadiePuedeEscribir("publico", [])).toBe(false);
    });

    it("solo el propietario y el master cambian el acceso", () => {
      expect(puedeAdministrarAcceso({ role: "master" })).toBe(true);
      expect(puedeAdministrarAcceso({ role: "colaborador", tenantRole: "owner" })).toBe(true);
      expect(puedeAdministrarAcceso({ role: "colaborador", tenantRole: "admin" })).toBe(false);
      expect(puedeAdministrarAcceso(null)).toBe(false);
    });
  });

  describe("llamadas a la API", () => {
    it("lee el acceso y la lista de la conexión", async () => {
      const api = cliente();
      api.get.mockResolvedValue({ acceso: "restringido", contactos: [], restringible: true });
      await expect(cargarAcceso(api, CID)).resolves.toEqual({ acceso: "restringido", contactos: [], restringible: true });
      expect(api.get).toHaveBeenCalledWith(`/admin/connections/${CID}/access`);
    });

    it("cambia el modo mandando solo `acceso`", async () => {
      const api = cliente();
      api.put.mockResolvedValue({});
      await cambiarAcceso(api, CID, "restringido");
      expect(api.put).toHaveBeenCalledWith(`/admin/connections/${CID}/access`, { acceso: "restringido" });
    });

    it("agrega un contacto con la etiqueta solo si la hay", async () => {
      const api = cliente();
      api.post.mockResolvedValue({});
      await agregarContacto(api, CID, "+57 300 123 4567", "  Yo ");
      expect(api.post).toHaveBeenLastCalledWith(`/admin/connections/${CID}/access/contacts`, { numero: "+57 300 123 4567", etiqueta: "Yo" });
      await agregarContacto(api, CID, "+57 300 123 4567", "   ");
      expect(api.post).toHaveBeenLastCalledWith(`/admin/connections/${CID}/access/contacts`, { numero: "+57 300 123 4567" });
    });

    it("quita un contacto por su id", async () => {
      const api = cliente();
      api.del.mockResolvedValue(undefined);
      await quitarContacto(api, CID, "k1");
      expect(api.del).toHaveBeenCalledWith(`/admin/connections/${CID}/access/contacts/k1`);
    });

    it("genera el código de vínculo", async () => {
      const api = cliente();
      api.post.mockResolvedValue({ codigo: "ABCD2345", expira_en_s: 600 });
      await expect(generarCodigo(api, CID)).resolves.toEqual({ codigo: "ABCD2345", expira_en_s: 600 });
      expect(api.post).toHaveBeenCalledWith(`/admin/connections/${CID}/access/link-code`);
    });

    it("pide los rechazos recientes con su tope", async () => {
      const api = cliente();
      api.get.mockResolvedValue({ items: [{ canal: "whatsapp", remitente: "whatsapp:+57300", at: "2026-12-14T10:00:00Z" }] });
      const items = await cargarRechazos(api, CID, 20);
      expect(items).toHaveLength(1);
      expect(api.get).toHaveBeenCalledWith(`/admin/connections/${CID}/access/rejections`, { limit: 20 });
    });

    it("si los rechazos no cargan devuelve vacío: es una pista, no debe romper la pantalla", async () => {
      const api = cliente();
      api.get.mockRejectedValue(new Error("boom"));
      await expect(cargarRechazos(api, CID, 20)).resolves.toEqual([]);
    });
  });
});
