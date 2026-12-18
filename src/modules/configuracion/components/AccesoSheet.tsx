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
  return "No se pudo guardar. Intenta de nuevo.";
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
      title={`Acceso · ${conexion?.label ?? ""}`}
      description="Quién puede escribirle a esta conexión."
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
      .catch(() => vivo && setError("No se pudo cargar el acceso de la conexión."))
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
      setError("No se pudo cargar el acceso de la conexión.");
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
      { text: "Cancelar", style: "cancel" },
      { text: accion, onPress: alConfirmar },
    ]);
  }

  const restringida = acceso?.acceso === "restringido";

  function cambiarModo() {
    if (!acceso) return;
    const siguiente = restringida ? "publico" : "restringido";
    confirmar(
      restringida ? "Volver pública la conexión" : "Restringir la conexión",
      restringida
        ? "Cualquier persona podrá escribirle y será atendida como cliente. Los contactos autorizados se conservan por si la restringes de nuevo."
        : "Solo las personas que autorices podrán escribirle. Quien no esté en la lista no recibirá respuesta.",
      restringida ? "Volver pública" : "Restringir",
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
      "Quitar contacto",
      `${identificadorLegible(canal, externalId)} dejará de poder escribir en su próximo mensaje.`,
      "Quitar",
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
                  <Text style={[shType.block, { color: c.text }]}>Quién puede escribir</Text>
                  <Badge label={restringida ? "Restringido" : "Público"} tone={restringida ? "accent" : "neutral"} />
                </View>
                <Text testID="acceso-modo" style={[shType.dense, { color: c.textMuted }]}>
                  {restringida
                    ? "Restringido: solo las personas de la lista pueden escribir. A los demás no se les responde y no se crea cliente."
                    : "Público: cualquiera puede escribirle y se atiende como cliente. Restríngela para un asistente personal o para uso interno."}
                </Text>
                {puedeAdministrar ? (
                  <Button
                    testID="acceso-cambiar"
                    variant={restringida ? "secondary" : "primary"}
                    loading={ocupado}
                    onPress={cambiarModo}
                  >
                    {restringida ? "Volver pública" : "Restringir acceso"}
                  </Button>
                ) : null}
              </View>
            ) : cargando ? (
              <Text style={[shType.dense, { color: c.textMuted }]}>Cargando…</Text>
            ) : null}

            {acceso && restringida ? (
              <View style={[styles.caja, caja]}>
                <Text style={[shType.block, { color: c.text }]}>Contactos autorizados</Text>

                {nadiePuedeEscribir(acceso.acceso, acceso.contactos) ? (
                  <Text
                    testID="acceso-sin-contactos"
                    accessibilityRole="alert"
                    style={[shType.dense, { color: c.statusWarningFg }]}
                  >
                    {`Nadie puede escribirle a esta conexión todavía. ${
                      modo === "numero"
                        ? "Agrega el primer número abajo."
                        : "Genera un código abajo y pídele a la persona que lo envíe."
                    }`}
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
                          accessibilityHint={`Quitar a ${identificadorLegible(contacto.canal, contacto.external_id)}`}
                          onPress={() => quitar(contacto.id, contacto.canal, contacto.external_id)}
                        >
                          Quitar
                        </Button>
                      ) : null}
                    </View>
                  ))}
                </View>

                {puedeAdministrar && modo === "numero" ? (
                  <View style={styles.formulario}>
                    <Field label="Número con indicativo">
                      <TextField
                        testID="acceso-numero"
                        value={numero}
                        onChangeText={setNumero}
                        keyboardType="phone-pad"
                        autoComplete="off"
                        placeholder="+57 300 123 4567"
                      />
                    </Field>
                    <Field label="Etiqueta (opcional)">
                      <TextField
                        testID="acceso-etiqueta"
                        value={etiqueta}
                        onChangeText={setEtiqueta}
                        maxLength={80}
                        placeholder="Yo, mi socio…"
                      />
                    </Field>
                    <Button
                      testID="acceso-agregar"
                      iconLeft="add"
                      loading={ocupado}
                      disabled={!numero.trim()}
                      onPress={() => void agregar()}
                    >
                      Agregar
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
                      Generar código de vínculo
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
                          Se usa una sola vez. Si generas otro, este deja de servir.
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {acceso && restringida ? (
              <View style={[styles.caja, caja]}>
                <Text style={[shType.block, { color: c.text }]}>Intentos rechazados recientes</Text>
                <Text style={[shType.dense, { color: c.textMuted }]}>
                  Quien no está en la lista no recibe respuesta. Si una persona dice que no le contestan, busca aquí su
                  número: quizá lo escribiste distinto. No se guarda lo que escribió.
                </Text>
                {rechazos.length === 0 ? (
                  <Text style={[shType.dense, { color: c.textMuted }]}>Sin intentos en los últimos 30 días.</Text>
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
