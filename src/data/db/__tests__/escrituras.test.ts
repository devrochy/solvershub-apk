import { migrarTablas } from "../migraciones";
import { crearSqliteFake } from "../../testing/fake-sqlite";
import {
  encolarEscritura,
  enviarEventosPendientes,
  registrarDespachador,
} from "../../escrituras";
import { AdminApiError } from "@core/api/admin";
import { eventosPendientes, listarEventos, totalEventos } from "../../repos/cola";

async function base() {
  const db = crearSqliteFake();
  await migrarTablas(db);
  return db;
}

const cliente = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), del: jest.fn() };

describe("escrituras encoladas (HU-APP-15)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("encola una escritura offline y el despachador la aplica al reconectar", async () => {
    const db = await base();
    const despachador = jest.fn().mockResolvedValue(undefined);
    registrarDespachador("comercio", despachador);

    await encolarEscritura(db, "comercio", "pedido_estado", { pedidoId: "o-1", status: "despachado" });
    expect(await totalEventos(db, "comercio")).toBe(1);

    const resultado = await enviarEventosPendientes(db, cliente, "comercio");
    expect(resultado).toEqual({ enviados: 1, errores: 0 });
    expect(despachador).toHaveBeenCalledWith(
      cliente,
      expect.objectContaining({ tipo: "pedido_estado" }),
    );
    expect((await eventosPendientes(db, "comercio")).length).toBe(0);
  });

  it("un error del despachador conserva el evento pendiente e incrementa intentos", async () => {
    const db = await base();
    registrarDespachador("comercio", jest.fn().mockRejectedValue(new Error("red")));

    await encolarEscritura(db, "comercio", "pedido_estado", { pedidoId: "o-1", status: "despachado" });
    const resultado = await enviarEventosPendientes(db, cliente, "comercio");

    expect(resultado).toEqual({ enviados: 0, errores: 1 });
    expect((await eventosPendientes(db, "comercio")).length).toBe(1);
    expect((await eventosPendientes(db, "comercio"))[0].intentos).toBe(1);
  });

  it("lo que el servidor rechaza no se reintenta y guarda el motivo (HU-TDA-13)", async () => {
    const db = await base();
    const despachador = jest.fn().mockRejectedValue(new AdminApiError(409, "order_expired", "Este pedido ya venció."));
    registrarDespachador("comercio", despachador);
    await encolarEscritura(db, "comercio", "pedido_estado", { pedidoId: "o-1", status: "despachado" });

    expect(await enviarEventosPendientes(db, cliente, "comercio")).toEqual({ enviados: 0, errores: 1 });
    expect(await enviarEventosPendientes(db, cliente, "comercio")).toEqual({ enviados: 0, errores: 0 });
    expect(despachador).toHaveBeenCalledTimes(1);
    const [evento] = await listarEventos(db, "comercio");
    expect(evento.estado).toBe("error");
    expect(JSON.parse(evento.payload)).toEqual({ pedidoId: "o-1", status: "despachado", rechazo: "Este pedido ya venció." });
  });

  it.each([401, 408, 429, 500, 503])("un %i sí se reintenta", async (estado) => {
    const db = await base();
    registrarDespachador("comercio", jest.fn().mockRejectedValue(new AdminApiError(estado, "x", "x")));
    await encolarEscritura(db, "comercio", "pedido_estado", { pedidoId: "o-1", status: "despachado" });
    await enviarEventosPendientes(db, cliente, "comercio");
    expect((await eventosPendientes(db, "comercio")).length).toBe(1);
  });

  it("sin despachador registrado no se envían los eventos", async () => {
    const db = await base();
    await encolarEscritura(db, "otro", "algo", { x: 1 });
    const resultado = await enviarEventosPendientes(db, cliente, "otro");
    expect(resultado).toEqual({ enviados: 0, errores: 1 });
  });
});
