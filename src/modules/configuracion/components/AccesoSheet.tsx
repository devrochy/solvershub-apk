import { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { AdminApiError } from "@core/api/admin";
import { useAdminApi } from "@core/session/use-admin-api";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, Field, Sheet, TextField, useKit } from "@shared/ui";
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
  quitarContacto,
  vencimientoLegible,
  type AccesoConexion,
  type Rechazo,
} from "../acceso";
import { t } from "@/core/i18n";

export interface ConexionDeAcceso {
  id: string;
  label: string;
  type_id: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  conexion: ConexionDeAcceso | null;
  /** Solo el propietario y el master cambian el acceso; los demás ven la pantalla sin acciones. */
  puedeAdministrar: boolean;
}

const RECHAZOS_A_MOSTRAR = 20;

function textoDeError(e: unknown): string {
  if (e instanceof AdminApiError) return mensajeErrorAcceso(e.code, e.message);
  return t("Couldn't save. Try again.");
}

/**
 * Acceso de una conexión (HU-PERS-04, ADR-0228): quién puede escribirle, su lista de contactos, el código de vínculo
 * (Telegram y QR) y los intentos rechazados. Un remitente rechazado no recibe respuesta: esta pantalla es la única
 * pista de un número mal escrito. Mismas acciones que la pestaña Acceso del panel.
 */
export function AccesoSheet({ visible, onClose, conexion, puedeAdministrar }: Props) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t("Access · {label}", { label: conexion?.label ?? "" })}
      description={t("Who can message this connection.")}
      testID="acceso-sheet"
    >
      {/* Se monta al abrir: cada apertura empieza de cero y vuelve a pedir el acceso a la API. */}
      {visible && conexion ? <CuerpoDeAcceso conexion={conexion} puedeAdministrar={puedeAdministrar} /> : null}
    </Sheet>
  );
}

function CuerpoDeAcceso({ conexion, puedeAdministrar }: { conexion: ConexionDeAcceso; puedeAdministrar: boolean }) {
  const api = useAdminApi();
  const { c } = useKit();
  const [acceso, setAcceso] = useState<AccesoConexion | null>(null);
  const [rechazos, setRechazos] = useState<Rechazo[]>([]);
  // Empieza cargando: el cuerpo se monta al abrir. Las recargas tras una acción ya muestran `ocupado`.
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [numero, setNumero] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [codigo, setCodigo] = useState<{ valor: string; expira: number } | null>(null);

  const typeId = conexion.type_id;
  const modo = modoDeAlta(typeId);
  const id = conexion.id;

  /** El acceso y, si está restringida, los rechazos recientes. */
  const traer = useCallback(async () => {
    const datos = await cargarAcceso(api, id);
    const lista = datos.acceso === "restringido" ? await cargarRechazos(api, id, RECHAZOS_A_MOSTRAR) : [];
    return { datos, lista };
  }, [api, id]);

  useEffect(() => {
    if (!id || modoDeAlta(typeId) === "ninguno") return;
    let vivo = true;
    traer()
      .then(({ datos, lista }) => {
        if (!vivo) return;
        setAcceso(datos);
        setRechazos(lista);
      })
      .catch(() => vivo && setError(t("Couldn't load the connection's access.")))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, [traer, id, typeId]);

  /** Vuelve a leer tras una acción, sin cerrar la hoja. */
  async function recargar() {
    try {
      const { datos, lista } = await traer();
      setAcceso(datos);
      setRechazos(lista);
    } catch {
      setError(t("Couldn't load the connection's access."));
    }
  }

  /** Corre una acción y recarga la lista sin cerrar la hoja. */
  async function correr(accion: () => Promise<unknown>): Promise<boolean> {
    setOcupado(true);
    setError(null);
    try {
      await accion();
      await recargar();
      return true;
    } catch (e) {
      setError(textoDeError(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  function confirmar(titulo: string, mensaje: string, accion: string, alConfirmar: () => void) {
    Alert.alert(titulo, mensaje, [
      { text: t("Cancel"), style: "cancel" },
      { text: accion, onPress: alConfirmar },
    ]);
  }

  const restringida = acceso?.acceso === "restringido";

  function cambiarModo() {
    if (!acceso) return;
    const siguiente = restringida ? "publico" : "restringido";
    confirmar(
      restringida ? t("Make the connection public") : t("Restrict the connection"),
      restringida
        ? t("Anyone will be able to message it and will be served as a customer. Authorized contacts are kept in case you restrict it again.")
        : t("Only the people you authorize will be able to message it. Anyone not on the list will get no reply."),
      restringida ? t("Make public") : t("Restrict"),
      () => void correr(() => cambiarAcceso(api, id, siguiente)),
    );
  }

  async function agregar() {
    const ok = await correr(() => agregarContacto(api, id, numero, etiqueta));
    if (ok) {
      setNumero("");
      setEtiqueta("");
    }
  }

  function quitar(contactoId: string, canal: string, externalId: string) {
    confirmar(
      t("Remove contact"),
      t("{identificadorLegible} won't be able to write from their next message.", { identificadorLegible: identificadorLegible(canal, externalId) }),
      t("Remove"),
      () => void correr(() => quitarContacto(api, id, contactoId)),
    );
  }

  async function nuevoCodigo() {
    await correr(async () => {
      const r = await generarCodigo(api, id);
      setCodigo({ valor: r.codigo, expira: r.expira_en_s });
    });
  }

  const caja = { borderColor: c.border, backgroundColor: c.surface2 };

  return (
      <View style={styles.contenido}>
        {modo === "ninguno" ? (
          <Text testID="acceso-sin-restringir" style={[shType.body, { color: c.textMuted }]}>
            {avisoSinRestringir(typeId)}
          </Text>
        ) : (
          <>
            {error ? (
              <Text testID="acceso-error" accessibilityRole="alert" style={[shType.dense, { color: c.statusDangerFg }]}>
                {error}
              </Text>
            ) : null}

            {acceso ? (
              <View style={[styles.caja, caja]}>
                <View style={styles.fila}>
                  <Text style={[shType.block, { color: c.text }]}>{t("Who can write")}</Text>
                  <Badge label={restringida ? t("Restricted") : t("Public")} tone={restringida ? "accent" : "neutral"} />
                </View>
                <Text testID="acceso-modo" style={[shType.dense, { color: c.textMuted }]}>
                  {restringida
                    ? t("Restricted: only people on the list can write. Others get no reply and no customer is created.")
                    : t("Public: anyone can message it and is served as a customer. Restrict it for a personal assistant or internal use.")}
                </Text>
                {puedeAdministrar ? (
                  <Button
                    testID="acceso-cambiar"
                    variant={restringida ? "secondary" : "primary"}
                    loading={ocupado}
                    onPress={cambiarModo}
                  >
                    {restringida ? t("Make public") : t("Restrict access")}
                  </Button>
                ) : null}
              </View>
            ) : cargando ? (
              <Text style={[shType.dense, { color: c.textMuted }]}>{t("Loading…")}</Text>
            ) : null}

            {acceso && restringida ? (
              <View style={[styles.caja, caja]}>
                <Text style={[shType.block, { color: c.text }]}>{t("Authorized contacts")}</Text>

                {nadiePuedeEscribir(acceso.acceso, acceso.contactos) ? (
                  <Text
                    testID="acceso-sin-contactos"
                    accessibilityRole="alert"
                    style={[shType.dense, { color: c.statusWarningFg }]}
                  >
                    {modo === "numero" ? t("No one can message this connection yet. Add the first number below.") : t("No one can message this connection yet. Generate a code below and ask the person to send it.")}
                  </Text>
                ) : null}

                <View testID="acceso-lista" style={styles.lista}>
                  {acceso.contactos.map((contacto) => (
                    <View key={contacto.id} style={[styles.fila, styles.item, { borderColor: c.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[shType.body, { color: c.text }]}>
                          {identificadorLegible(contacto.canal, contacto.external_id)}
                        </Text>
                        {contacto.etiqueta ? (
                          <Text style={[shType.caption, { color: c.textMuted }]}>{contacto.etiqueta}</Text>
                        ) : null}
                      </View>
                      {puedeAdministrar ? (
                        <Button
                          testID={`acceso-quitar-${contacto.id}`}
                          variant="ghost"
                          size="sm"
                          disabled={ocupado}
                          accessibilityHint={t("Remove {identificadorLegible}", { identificadorLegible: identificadorLegible(contacto.canal, contacto.external_id) })}
                          onPress={() => quitar(contacto.id, contacto.canal, contacto.external_id)}
                        >
                          {t("Remove")}
                        </Button>
                      ) : null}
                    </View>
                  ))}
                </View>

                {puedeAdministrar && modo === "numero" ? (
                  <View style={styles.formulario}>
                    <Field label={t("Number with country code")}>
                      <TextField
                        testID="acceso-numero"
                        value={numero}
                        onChangeText={setNumero}
                        keyboardType="phone-pad"
                        autoComplete="off"
                        placeholder="+57 300 123 4567"
                      />
                    </Field>
                    <Field label={t("Label (optional)")}>
                      <TextField
                        testID="acceso-etiqueta"
                        value={etiqueta}
                        onChangeText={setEtiqueta}
                        maxLength={80}
                        placeholder={t("Me, my partner…")}
                      />
                    </Field>
                    <Button
                      testID="acceso-agregar"
                      iconLeft="add"
                      loading={ocupado}
                      disabled={!numero.trim()}
                      onPress={() => void agregar()}
                    >
                      {t("Add")}
                    </Button>
                  </View>
                ) : null}

                {puedeAdministrar && modo === "codigo" ? (
                  <View style={styles.formulario}>
                    <Button
                      testID="acceso-generar-codigo"
                      variant="secondary"
                      loading={ocupado}
                      onPress={() => void nuevoCodigo()}
                    >
                      {t("Generate link code")}
                    </Button>
                    {codigo ? (
                      <View style={[styles.caja, { borderColor: c.border, backgroundColor: c.surface }]}>
                        <Text
                          testID="acceso-codigo"
                          selectable
                          style={[shType.hero, styles.codigo, { color: c.text }]}
                        >
                          {codigo.valor}
                        </Text>
                        <Text testID="acceso-vence" style={[shType.caption, { color: c.textMuted }]}>
                          {vencimientoLegible(codigo.expira)}
                        </Text>
                        <Text testID="acceso-instruccion" style={[shType.dense, { color: c.text }]}>
                          {instruccionDeCodigo(typeId)}
                        </Text>
                        <Text style={[shType.caption, { color: c.textMuted }]}>
                          {t("It's used only once. If you generate another, this one stops working.")}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {acceso && restringida ? (
              <View style={[styles.caja, caja]}>
                <Text style={[shType.block, { color: c.text }]}>{t("Recent rejected attempts")}</Text>
                <Text style={[shType.dense, { color: c.textMuted }]}>
                  {t("Anyone not on the list gets no reply. If a person says they aren't getting answers, look for their number here: you may have typed it differently. What they wrote isn't saved.")}
                </Text>
                {rechazos.length === 0 ? (
                  <Text style={[shType.dense, { color: c.textMuted }]}>{t("No attempts in the last 30 days.")}</Text>
                ) : (
                  <View style={styles.lista}>
                    {rechazos.map((r) => (
                      <View
                        key={`${r.remitente}-${r.at}`}
                        style={[styles.fila, styles.item, { borderColor: c.border }]}
                      >
                        <Text style={[shType.body, { color: c.text, flex: 1 }]}>
                          {identificadorLegible(r.canal, r.remitente)}
                        </Text>
                        <Text style={[shType.caption, { color: c.textMuted }]}>{haceCuanto(r.at)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </>
        )}
      </View>
  );
}

const styles = StyleSheet.create({
  contenido: { gap: shSpace["4"] },
  caja: { borderWidth: 1, borderRadius: shRadius.md, padding: shSpace["4"], gap: shSpace["3"] },
  fila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: shSpace["3"] },
  lista: { gap: shSpace["2"] },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: shSpace["2"] },
  formulario: { gap: shSpace["3"] },
  codigo: { letterSpacing: 4, fontVariant: ["tabular-nums"] },
});
