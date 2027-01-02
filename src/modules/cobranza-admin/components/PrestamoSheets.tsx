import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { shDensity, shRadius, shSpace, shType } from "@core/theme/tokens";
import { AdminApiError } from "@core/api/admin";
import { useAdminApi } from "@core/session/use-admin-api";
import { Button, Field, Sheet, TextField, useKit } from "@shared/ui";
import { etiquetaEstadoCuota, formatearCop, formatearFecha } from "@shared/domain/formato-clientes";
import {
  actualizarCuota,
  crearPrestamo,
  eliminarCuota,
  registrarAbono,
  registrarPago,
  type CuotaOut,
  type Loan,
} from "../api";
import { t } from "@/core/i18n";

const METODOS = ["efectivo", "transferencia", "nequi", "daviplata", "otro"];
const ESTADOS_CUOTA = ["pendiente", "pagada", "atrasada", "parcial"];

/** Alta de préstamo: valor, interés, cuotas, días entre cuotas y fecha. */
export function PrestamoSheet({
  visible,
  onClose,
  clienteId,
  onCreado,
}: {
  visible: boolean;
  onClose: () => void;
  clienteId: string;
  onCreado: () => void;
}) {
  const { c } = useKit();
  const api = useAdminApi();
  const [valor, setValor] = useState("");
  const [cuotas, setCuotas] = useState("4");
  const [interes, setInteres] = useState("0");
  const [dias, setDias] = useState("7");
  const [fecha, setFecha] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir la hoja se reinicia el formulario */
  useEffect(() => {
    if (!visible) return;
    setValor("");
    setCuotas("4");
    setInteres("0");
    setDias("7");
    setFecha(new Date().toISOString().slice(0, 10));
    setError(null);
  }, [visible]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const guardar = async () => {
    const valorNumero = Number(valor);
    const cuotasNumero = Number(cuotas);
    const interesNumero = Number(interes);
    const diasNumero = Number(dias);
    if (!Number.isFinite(valorNumero) || valorNumero <= 0) {
      setError(t("The loan amount must be greater than zero."));
      return;
    }
    if (!Number.isInteger(cuotasNumero) || cuotasNumero < 1) {
      setError(t("The number of installments must be at least 1."));
      return;
    }
    if (!Number.isFinite(interesNumero) || interesNumero < 0) {
      setError(t("Interest can't be negative."));
      return;
    }
    if (!Number.isInteger(diasNumero) || diasNumero < 1) {
      setError(t("The days between installments must be at least 1."));
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await crearPrestamo(api, clienteId, {
        valor: valorNumero,
        num_cuotas: cuotasNumero,
        tipo_interes: interesNumero,
        dias_entre_cuotas: diasNumero,
        fecha_otorgado: fecha || null,
      });
      onCreado();
      onClose();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : t("Couldn't create the loan."));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t("New loan")}
      description={t("Creates the installment schedule and deducts the disbursement from the portfolio's cash.")}
      testID="prestamo-form"
      footer={
        <View style={styles.pie}>
          <Button variant="secondary" onPress={onClose} disabled={guardando} style={styles.flex}>
            {t("Cancel")}
          </Button>
          <Button testID="prestamo-crear" loading={guardando} onPress={() => void guardar()} style={styles.flex}>
            {t("Create loan")}
          </Button>
        </View>
      }
    >
      <View style={styles.contenido}>
        <Field label={t("Amount lent")} required>
          <TextField testID="prestamo-valor" value={valor} onChangeText={setValor} keyboardType="number-pad" />
        </Field>
        <Field label={t("Interest (%)")}>
          <TextField testID="prestamo-interes" value={interes} onChangeText={setInteres} keyboardType="number-pad" />
        </Field>
        <Field label={t("Installments")}>
          <TextField testID="prestamo-cuotas" value={cuotas} onChangeText={setCuotas} keyboardType="number-pad" />
        </Field>
        <Field label={t("Days between installments")}>
          <TextField testID="prestamo-dias" value={dias} onChangeText={setDias} keyboardType="number-pad" />
        </Field>
        <Field label={t("Date granted")} hint={t("Format YYYY-MM-DD")}>
          <TextField testID="prestamo-fecha" value={fecha} onChangeText={setFecha} maxLength={10} />
        </Field>
        {error ? (
          <Text testID="prestamo-error" style={[shType.dense, { color: c.statusDangerFg }]}>
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** Pago de una cuota o abono libre al préstamo. */
export function MovimientoSheet({
  visible,
  onClose,
  prestamo,
  tipo,
  onGuardado,
}: {
  visible: boolean;
  onClose: () => void;
  prestamo: Loan;
  tipo: "pago" | "abono";
  onGuardado: () => void;
}) {
  const { c, relleno } = useKit();
  const api = useAdminApi();
  const [valor, setValor] = useState("");
  const [metodo, setMetodo] = useState("efectivo");
  const [cuotaId, setCuotaId] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendientes = prestamo.cuotas.filter((cuota) => (cuota.estatus ?? cuota.estado) !== "pagada");

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir la hoja se reinicia el formulario */
  useEffect(() => {
    if (!visible) return;
    setValor("");
    setMetodo("efectivo");
    setCuotaId("");
    setError(null);
  }, [visible]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const guardar = async () => {
    const numero = Number(valor);
    if (!Number.isFinite(numero) || numero <= 0) {
      setError(t("Enter an amount greater than zero."));
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      if (tipo === "pago") {
        await registrarPago(api, prestamo.id, {
          valor: numero,
          metodo_pago: metodo,
          cuota_id: cuotaId || null,
        });
      } else {
        await registrarAbono(api, prestamo.id, { valor: numero, metodo_pago: metodo });
      }
      onGuardado();
      onClose();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : t("Couldn't record the transaction."));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={tipo === "pago" ? t("Record payment") : t("Record partial payment")}
      description={
        tipo === "pago"
          ? t("The payment can be linked to an installment and adds to the cash register.")
          : t("Partial payment toward the loan balance without marking an installment; adds to cash.")
      }
      testID="movimiento-form"
      footer={
        <View style={styles.pie}>
          <Button variant="secondary" onPress={onClose} disabled={guardando} style={styles.flex}>
            {t("Cancel")}
          </Button>
          <Button testID="movimiento-guardar" loading={guardando} onPress={() => void guardar()} style={styles.flex}>
            {tipo === "pago" ? t("Record payment") : t("Record partial payment")}
          </Button>
        </View>
      }
    >
      <View style={styles.contenido}>
        <Field label={t("Value")} required>
          <TextField testID="movimiento-valor" value={valor} onChangeText={setValor} keyboardType="number-pad" />
        </Field>
        {tipo === "pago" && pendientes.length > 0 ? (
          <View style={styles.campo}>
            <Text style={[shType.label, { color: c.text }]}>{t("Installment (optional)")}</Text>
            <View style={styles.chips}>
              <Opcion
                testID="movimiento-cuota-sin"
                label={t("No installment")}
                selected={!cuotaId}
                onPress={() => setCuotaId("")}
              />
              {pendientes.map((cuota) => (
                <Opcion
                  key={cuota.id}
                  testID={`movimiento-cuota-${cuota.id}`}
                  label={`#${cuota.numero} · ${formatearCop(cuota.valor)}`}
                  selected={cuotaId === cuota.id}
                  onPress={() => {
                    setCuotaId(cuota.id);
                    setValor(String(cuota.valor));
                  }}
                />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.campo}>
          <Text style={[shType.label, { color: c.text }]}>{t("Method")}</Text>
          <View style={styles.chips}>
            {METODOS.map((item) => (
              <Pressable
                key={item}
                testID={`movimiento-metodo-${item}`}
                accessibilityRole="radio"
                accessibilityLabel={item}
                accessibilityState={{ selected: metodo === item }}
                onPress={() => setMetodo(item)}
                style={[
                  styles.opcion,
                  {
                    borderColor: metodo === item ? relleno.primario : c.controlBorder,
                    backgroundColor: metodo === item ? relleno.primario : c.surface,
                  },
                ]}
              >
                <Text style={[shType.label, { color: metodo === item ? relleno.sobrePrimario : c.text }]}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        {error ? (
          <Text testID="movimiento-error" style={[shType.dense, { color: c.statusDangerFg }]}>
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** Edición y borrado de una cuota del plan. */
export function CuotaSheet({
  visible,
  onClose,
  cuota,
  onGuardado,
}: {
  visible: boolean;
  onClose: () => void;
  cuota: CuotaOut;
  onGuardado: () => void;
}) {
  const { c, relleno } = useKit();
  const api = useAdminApi();
  const [valor, setValor] = useState("");
  const [vence, setVence] = useState("");
  const [estatus, setEstatus] = useState("pendiente");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir la hoja se reinicia el formulario */
  useEffect(() => {
    if (!visible) return;
    setValor(String(cuota.valor ?? cuota.monto ?? ""));
    setVence(cuota.vence ?? cuota.fecha_vencimiento ?? "");
    setEstatus(cuota.estatus ?? cuota.estado ?? "pendiente");
    setError(null);
  }, [visible, cuota]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const guardar = async () => {
    const numero = Number(valor);
    if (!Number.isFinite(numero) || numero <= 0) {
      setError(t("The installment amount must be greater than zero."));
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await actualizarCuota(api, cuota.id, { valor: numero, vence, estatus });
      onGuardado();
      onClose();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : t("Couldn't save the installment."));
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = () => {
    Alert.alert(t("Delete installment"), t("Delete installment #{numero} from the plan?", { numero: cuota.numero }), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: () => {
          setGuardando(true);
          void eliminarCuota(api, cuota.id)
            .then(() => {
              onGuardado();
              onClose();
            })
            .catch((err) => {
              setError(err instanceof AdminApiError ? err.message : t("Couldn't delete the installment."));
            })
            .finally(() => setGuardando(false));
        },
      },
    ]);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t("Installment #{numero}", { numero: cuota.numero })}
      description={t("Adjust the amount, due date or status; you can also remove it from the schedule.")}
      testID="cuota-form"
      footer={
        <View style={styles.pie}>
          <Button variant="danger" onPress={eliminar} disabled={guardando} style={styles.flex}>
            {t("Delete")}
          </Button>
          <Button testID="cuota-guardar" loading={guardando} onPress={() => void guardar()} style={styles.flex}>
            {t("Save installment")}
          </Button>
        </View>
      }
    >
      <View style={styles.contenido}>
        <Field label={t("Value")} required>
          <TextField testID="cuota-valor" value={valor} onChangeText={setValor} keyboardType="number-pad" />
        </Field>
        <Field label={t("Due")} hint={t("Format YYYY-MM-DD")}>
          <TextField testID="cuota-vence" value={vence} onChangeText={setVence} maxLength={10} />
        </Field>
        <View style={styles.campo}>
          <Text style={[shType.label, { color: c.text }]}>{t("Status")}</Text>
          <View style={styles.chips}>
            {ESTADOS_CUOTA.map((item) => (
              <Pressable
                key={item}
                testID={`cuota-estado-${item}`}
                accessibilityRole="radio"
                accessibilityLabel={etiquetaEstadoCuota(item)}
                accessibilityState={{ selected: estatus === item }}
                onPress={() => setEstatus(item)}
                style={[
                  styles.opcion,
                  {
                    borderColor: estatus === item ? relleno.primario : c.controlBorder,
                    backgroundColor: estatus === item ? relleno.primario : c.surface,
                  },
                ]}
              >
                <Text style={[shType.label, { color: estatus === item ? relleno.sobrePrimario : c.text }]}>
                  {etiquetaEstadoCuota(item)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Text style={[shType.caption, { color: c.textMuted }]}>
          {t("Created, due on {formatearFecha}.", { formatearFecha: formatearFecha(cuota.vence ?? cuota.fecha_vencimiento) })}
        </Text>
        {error ? (
          <Text testID="cuota-error" style={[shType.dense, { color: c.statusDangerFg }]}>
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

function Opcion({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { c, relleno } = useKit();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.opcion,
        {
          borderColor: selected ? relleno.primario : c.controlBorder,
          backgroundColor: selected ? relleno.primario : c.surface,
        },
      ]}
    >
      <Text style={[shType.label, { color: selected ? relleno.sobrePrimario : c.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenido: { gap: shSpace[3] },
  campo: { gap: shSpace[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2] },
  opcion: {
    justifyContent: "center",
    minHeight: shDensity.controlLg,
    borderWidth: 1,
    borderRadius: shRadius.pill,
    paddingHorizontal: shSpace[3],
  },
  pie: { flexDirection: "row", gap: shSpace[2], flex: 1 },
  flex: { flex: 1 },
});
