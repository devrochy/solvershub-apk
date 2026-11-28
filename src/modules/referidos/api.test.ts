import type { ClienteAdmin } from "@core/api/admin";
import { leerMiCodigo, listarReferidos } from "./api";

const get = jest.fn();
const api = { get } as unknown as ClienteAdmin;

beforeEach(() => get.mockReset());

describe("api de referidos (HU-REF-15)", () => {
  it("lee el código con GET /referidos/mi-codigo", async () => {
    get.mockResolvedValue({ codigo: "K7M3PQ2X" });
    await expect(leerMiCodigo(api)).resolves.toEqual({ codigo: "K7M3PQ2X" });
    expect(get).toHaveBeenCalledWith("/referidos/mi-codigo");
  });

  it("lista con el cursor y sin enviar nada más (solo lectura)", async () => {
    get.mockResolvedValue({ items: [] });
    await listarReferidos(api);
    expect(get).toHaveBeenLastCalledWith("/referidos/mis-referidos", { cursor: undefined });
    await listarReferidos(api, { cursor: "c-2" });
    expect(get).toHaveBeenLastCalledWith("/referidos/mis-referidos", { cursor: "c-2" });
  });
});
