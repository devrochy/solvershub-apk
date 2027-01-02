import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { shType } from "@core/theme/tokens";
import { formatearCop, formatearFechaHora } from "@shared/domain/formato-clientes";
import { Button, Field, RadioGroup, TextField } from "@shared/ui";
import type { OrderDetailOut, OrderOut } from "../api";
import {
  avisoDeInventario,
  cuerpoDelCobro,
  cuerpoDelMotivo,
  faltaElMotivo,
  faltaParaCobrar,
  MOTIVOS_DE_CANCELACION,
  MOTIVOS_DE_DEVOLUCION,
  porDevolver,
  renglonesPorDevolver,
  type Cobro,
  type CuerpoDeCancelacion,
  type CuerpoDeDevolucion,
  type CuerpoDelCobro,
  type MetodoDeCobro,
  type Motivo,
  type MotivoDeCancelacion,
  type MotivoDeDevolucion,
} from "../cobro-y-devolucion";
import { METODOS_DE_MOSTRADOR } from "../pedido-de-mostrador";
import { leerPrecio } from "../precio";
import { t } from "@/core/i18n";

/** Formularios que registran algo en un pedido una sola vez: ocupan la hoja del pedido mientras se llenan. */
type Comun<C> = { enviando: boolean; alEnviar: (cuerpo: C) => void; alVolver: () => void };

function Formulario({
  testID,
  titulo,
  efecto,
  boton,
  listo,
  enviando,
  destructivo = false,
  alEnviar,
  alVolver,
  children,
}: {
  testID: string;
  titulo: string;
  efecto: string;
  boton: string;
  listo: boolean;
  enviando: boolean;
  destructivo?: boolean;
  alEnviar: () => void;
  alVolver: () => void;
  children: ReactNode;
}) {
  const { colores } = useTheme();
  return (
    <View testID={testID} style={{ gap: 14 }}>
      <Text accessibilityRole="header" style={[shType.label, { color: colores.texto }]}>
        {titulo}
      </Text>
      <Text style={{ color: colores.texto }}>{efecto}</Text>
      {children}
      <View style={styles.botones}>
        <Button testID={`${testID}-volver`} variant="ghost" disabled={enviando} onPress={alVolver}>
          {t("Back")}
        </Button>
        <Button testID={`${testID}-enviar`} variant={destructivo ? "danger" : "primary"} loading={enviando} disabled={!listo} onPress={alEnviar}>
          {boton}
        </Button>
      </View>
    </View>
  );
}

/** El motivo del catálogo y su nota, obligatoria con «Otro». */
function CamposDeMotivo<M extends string>({
  testID,
  motivos,
  valor,
  alCambiar,
}: {
  testID: string;
  motivos: Record<M, string>;
  valor: Motivo<M>;
  alCambiar: (m: Motivo<M>) => void;
}) {
  const otro = valor.motivo === "otro";
  return (
    <>
      <Field label={t("Reason")} required>
        <RadioGroup
          testID={`${testID}-motivo`}
          label={t("Reason")}
          options={(Object.entries(motivos) as [M, string][]).map(([value, label]) => ({ value, label }))}
          value={valor.motivo ?? undefined}
          onValueChange={(m) => alCambiar({ ...valor, motivo: m as M })}
        />
      </Field>
      <Field label={otro ? t("What happened?") : t("Note (optional)")} required={otro}>
        <TextField testID={`${testID}-nota`} value={valor.nota} onChangeText={(nota) => alCambiar({ ...valor, nota })} maxLength={300} multiline />
      </Field>
    </>
  );
}

/** La factura no se toca desde aquí: hay que decirlo antes de confirmar. */
function AvisoDeFactura() {
  const { colores } = useTheme();
  return (
    <Text style={{ color: colores.texto }}>
      {t("This order already has an invoice and it won't change. Issue the credit note in your invoicing provider.")}
    </Text>
  );
}

/** Cómo pagó el cliente (HU-MOS-02): en efectivo, cuánto entregó y su cambio; en los demás, la referencia. */
export function RegistrarPago({ pedido, enviando, alEnviar, alVolver }: Comun<CuerpoDelCobro> & { pedido: OrderOut }) {
  const { colores } = useTheme();
  const acordado = METODOS_DE_MOSTRADOR.find((m) => m.valor === pedido.payment_method);
  const [cobro, setCobro] = useState<Cobro>({
    metodo: acordado?.valor ?? "efectivo",
    referencia: "",
    recibido: String(Math.ceil(pedido.total)),
  });
  const falta = faltaParaCobrar(cobro, pedido.total);
  const texto = { color: colores.texto };
  return (
    <Formulario
      testID="cobro"
      titulo={t("Record payment")}
      efecto={t("Order total: {total}.", { total: formatearCop(pedido.total) })}
      boton={t("Record payment")}
      listo={falta === null}
      enviando={enviando}
      alEnviar={() => alEnviar(cuerpoDelCobro(cobro))}
      alVolver={alVolver}
    >
      <Field label={t("How they paid")}>
        <RadioGroup
          testID="cobro-metodo"
          label={t("How they paid")}
          options={METODOS_DE_MOSTRADOR.map((m) => ({ value: m.valor, label: m.etiqueta }))}
          value={cobro.metodo}
          onValueChange={(m) => setCobro({ ...cobro, metodo: m as MetodoDeCobro })}
        />
      </Field>
      {cobro.metodo === "efectivo" ? (
        <>
          <Field label={t("Amount received")} error={falta} required>
            <TextField testID="cobro-recibido" value={cobro.recibido} onChangeText={(recibido) => setCobro({ ...cobro, recibido })} keyboardType="numeric" maxLength={16} />
          </Field>
          <View style={styles.linea} accessibilityLiveRegion="polite">
            <Text style={[texto, styles.crece]}>{t("Change||vueltas")}</Text>
            <Text testID="cobro-cambio" style={[shType.label, texto]}>
              {formatearCop(Math.max(0, (leerPrecio(cobro.recibido) ?? 0) - pedido.total))}
            </Text>
          </View>
        </>
      ) : (
        <Field label={t("Payment reference")} hint={t("The number on the card receipt or the transfer.")} required>
          <TextField testID="cobro-referencia" value={cobro.referencia} onChangeText={(referencia) => setCobro({ ...cobro, referencia })} maxLength={120} autoCorrect={false} />
        </Field>
      )}
    </Formulario>
  );
}

/** Cancelar un pedido sin entregar, con su motivo (HU-MOS-03). */
export function CancelarPedido({
  pedido,
  conFactura,
  enviando,
  alEnviar,
  alVolver,
}: Comun<CuerpoDeCancelacion> & { pedido: OrderOut; conFactura: boolean }) {
  const [motivo, setMotivo] = useState<Motivo<MotivoDeCancelacion>>({ motivo: null, nota: "" });
  return (
    <Formulario
      testID="cancelacion"
      titulo={t("Cancel the order")}
      efecto={
        pedido.payment_status === "pagado"
          ? t("Its products go back to stock: don't add them by hand. The customer already paid: return the money and then record the refund on this order.")
          : t("Its products go back to stock: don't add them by hand.")
      }
      boton={t("Cancel the order")}
      destructivo
      listo={faltaElMotivo(motivo) === null}
      enviando={enviando}
      alEnviar={() => alEnviar(cuerpoDelMotivo(motivo))}
      alVolver={alVolver}
    >
      <CamposDeMotivo testID="cancelacion" motivos={MOTIVOS_DE_CANCELACION} valor={motivo} alCambiar={setMotivo} />
      {conFactura ? <AvisoDeFactura /> : null}
    </Formulario>
  );
}

/** Devolver parte de un pedido ya cobrado (HU-MOS-03). El dinero se devuelve por fuera. */
export function DevolverProductos({ pedido, enviando, alEnviar, alVolver }: Comun<CuerpoDeDevolucion> & { pedido: OrderDetailOut }) {
  const { colores } = useTheme();
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [motivo, setMotivo] = useState<Motivo<MotivoDeDevolucion>>({ motivo: null, nota: "" });
  const items = renglonesPorDevolver(pedido, cantidades);
  return (
    <Formulario
      testID="devolucion"
      titulo={t("Return products")}
      efecto={t("The units go back to stock: don't add them by hand. This doesn't refund the money; do that separately.")}
      boton={t("Record the return")}
      listo={items.length > 0 && faltaElMotivo(motivo) === null}
      enviando={enviando}
      alEnviar={() => alEnviar({ ...cuerpoDelMotivo(motivo), items })}
      alVolver={alVolver}
    >
      {pedido.line_items.map((l) => {
        const [id, quedan] = [l.id, porDevolver(l)];
        if (!id || quedan === 0) return null;
        const unidades = items.find((i) => i.order_item_id === id)?.quantity;
        return (
          <View key={id} style={styles.renglon}>
            <View style={styles.crece}>
              <Text style={{ color: colores.texto }}>{l.name}</Text>
              <Text style={[shType.caption, { color: colores.textoSuave }]}>{t("Up to {quedan}", { quedan })}</Text>
            </View>
            <TextField
              testID={`devolver-${id}`}
              accessibilityLabel={t("Units of {name} returned", { name: l.name })}
              value={unidades ? String(unidades) : ""}
              placeholder="0"
              onChangeText={(v) => setCantidades((c) => ({ ...c, [id]: Math.min(quedan, Number(v.replace(/\D/g, ""))) }))}
              keyboardType="number-pad"
              selectTextOnFocus
              style={styles.unidades}
            />
          </View>
        );
      })}
      <CamposDeMotivo testID="devolucion" motivos={MOTIVOS_DE_DEVOLUCION} valor={motivo} alCambiar={setMotivo} />
      {pedido.has_invoice ? <AvisoDeFactura /> : null}
    </Formulario>
  );
}

/** Las devoluciones del pedido, con lo que el cliente había pagado por esas unidades. */
export function HistoriaDeDevoluciones({ pedido }: { pedido: OrderDetailOut }) {
  const { colores } = useTheme();
  const nombres = new Map(pedido.line_items.map((l) => [l.id, l.name]));
  const texto = { color: colores.texto };
  return (
    <>
      {(pedido.returns ?? []).map((d) => {
        const aviso = avisoDeInventario(d);
        return (
          <View key={d.id} testID={`devolucion-${d.id}`} style={{ gap: 2 }}>
            <View style={styles.linea}>
              <Text style={[texto, styles.crece]}>{d.items.map((i) => `${i.quantity} × ${nombres.get(i.order_item_id) ?? t("Product")}`).join(", ")}</Text>
              <Text style={texto}>{formatearCop(d.amount)}</Text>
            </View>
            <Text style={{ color: colores.textoSuave }}>
              {[formatearFechaHora(d.created_at), MOTIVOS_DE_DEVOLUCION[d.reason as MotivoDeDevolucion] ?? d.reason, d.note].filter(Boolean).join(" · ")}
            </Text>
            {aviso ? <Text style={texto}>{aviso}</Text> : null}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  botones: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  linea: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  renglon: { flexDirection: "row", alignItems: "center", gap: 12 },
  crece: { flex: 1 },
  unidades: { width: 72, textAlign: "center" },
});
