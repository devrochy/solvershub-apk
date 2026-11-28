import { puedeVerReferidos } from "./acceso";

const base = { role: "admin", tenantId: "t-1", permissions: { referidos: "write" } };

describe("puedeVerReferidos (sección RBAC `referidos`, solo owner)", () => {
  it("con la sección, sí", () => expect(puedeVerReferidos(base)).toBe(true));
  it("sin la sección (colaborador, gestor), no", () => expect(puedeVerReferidos({ ...base, permissions: {} })).toBe(false));
  it("el master no tiene negocio que referir", () => expect(puedeVerReferidos({ ...base, role: "master" })).toBe(false));
  it("sin negocio activo o sin sesión, no", () => {
    expect(puedeVerReferidos({ ...base, tenantId: null })).toBe(false);
    expect(puedeVerReferidos(null)).toBe(false);
  });
});
