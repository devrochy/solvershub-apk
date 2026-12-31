import { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import { useAdminSession } from "@core/session/admin-session-context";
import { shSpace, shType } from "@core/theme/tokens";
import { prepararFotoDeProducto } from "@shared/media/preparar-foto-producto";
import { Badge, Button, EmptyState, Field, IconButton, RadioGroup, TextField, useKit } from "@shared/ui";
import {
  MAX_FOTOS,
  ErrorDeFoto,
  cargarEstadoDeImportacion,
  cargarEstadoDePrueba,
  columnasVisibles,
  confirmarPrecarga,
  conteoLegible,
  cotizarFotos,
  editarCelda,
  erroresDeLaFila,
  filaDesdeFoto,
  generarDatosDePrueba,
  quitarFila,
  registrosDesdeFilas,
  siguienteNumero,
  subirFoto,
  textoDeCotizacion,
  validarPrecarga,
  type CotizacionFotos,
  type EstadoDatosDePrueba,
  type EstadoImportacion,
  type FilaEditable,
  type RegistroDePrueba,
  type VistaPrevia,
} from "./carga";
import { t } from "@/core/i18n";

/** Lo que el paso le entrega a «Lo cargado»: la lista local, por si la API de registros no existe (producción). */
export interface Cargado {
  registros: RegistroDePrueba[];
  resumen: string;
}

type Modo = "generar" | "fotos" | null;
type Elegida = ImagePicker.ImagePickerAsset;

/**
 * Paso «Datos» del asistente en la app (SPEC-45, HU-AOS-73): generar datos de prueba (solo en test) o cargar el
 * catálogo desde fotos de la cámara o la galería, una foto por producto, cotizando los créditos antes. El CSV se
 * importa desde el panel web. Cada opción aparece solo si la API la ofrece para este agente.
 */
export function PasoDatos({
  api,
  agenteId,
  onCargado,
  onSeguirSinDatos,
}: {
  api: ClienteAdmin;
  agenteId: string;
  onCargado: (c: Cargado) => void;
  /**
   * Ruta de lanzamiento (HU-APP-23): sin ninguna forma de carga (fuera de test, todo tipo salvo Ventas), el paso
   * muestra un estado vacío con «Seguir sin datos», que pasa a la estación siguiente.
   */
  onSeguirSinDatos?: () => void;
}) {
  const { c, tonos } = useKit();
  const { sesion } = useAdminSession();
  const [prueba, setPrueba] = useState<EstadoDatosDePrueba | null>(null);
  const [importacion, setImportacion] = useState<EstadoImportacion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [modo, setModo] = useState<Modo>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fotos, setFotos] = useState<Elegida[]>([]);
  const [cotizacion, setCotizacion] = useState<CotizacionFotos | null>(null);
  const [avance, setAvance] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaEditable[]>([]);
  const [vista, setVista] = useState<VistaPrevia | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([cargarEstadoDePrueba(api, agenteId), cargarEstadoDeImportacion(api, agenteId)]).then(([p, i]) => {
      if (!vivo) return;
      setPrueba(p?.disponible ? p : null);
      setImportacion(i?.disponible && i.plantilla ? i : null);
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, [api, agenteId]);

  const plantilla = importacion?.plantilla ?? null;
  const conFotos = Boolean(plantilla?.importa_fotos);

  if (cargando) {
    return <ActivityIndicator testID="datos-cargando" />;
  }

  const opciones = [
    ...(prueba
      ? [{ value: "generar", label: t("Generate test data"), description: t("AI creates sample data based on your business description. Only in the test environment.") }]
      : []),
    ...(conFotos
      ? [{ value: "fotos", label: t("Upload from photos"), description: t("One photo per product: AI suggests name, category and price if visible. It costs credits and we tell you how many beforehand.") }]
      : []),
  ];

  if (opciones.length === 0 && onSeguirSinDatos) {
    return (
      <EmptyState
        icon="inventory-2"
        title={t("There's no data to load for this type for now")}
        description={t("You can still test it at the next stop and load data into it later, when it's available.")}
        action={{ label: t("Continue without data"), onPress: onSeguirSinDatos }}
        testID="datos-vacio"
      />
    );
  }

  async function generar() {
    setError(null);
    setTrabajando(true);
    try {
      const lote = await generarDatosDePrueba(api, agenteId);
      onCargado({ registros: [], resumen: t("Done: {conteo}.", { conteo: conteoLegible(lote.conteos) }) });
    } catch (e) {
      setError(
        e instanceof AdminApiError && e.code === "descripcion_requerida"
          ? t("Your business description is missing: write it in Settings › Identity and try again.")
          : e instanceof AdminApiError
            ? e.message
            : t("The connection dropped. Try again."),
      );
    } finally {
      setTrabajando(false);
    }
  }

  async function agregar(origen: "camara" | "galeria") {
    setError(null);
    const permiso =
      origen === "camara"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permiso.granted) {
      setError(origen === "camara" ? t("Permission is needed to use the camera.") : t("Permission is needed to access your photos."));
      return;
    }
    const resultado =
      origen === "camara"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: true,
            selectionLimit: MAX_FOTOS,
            quality: 0.8,
          });
    if (resultado.canceled) return;
    const todas = [...fotos, ...resultado.assets].slice(0, MAX_FOTOS);
    if (fotos.length + resultado.assets.length > MAX_FOTOS) setError(t("The first {MAX_FOTOS} photos of this batch are taken.", { MAX_FOTOS }));
    setFotos(todas);
    setCotizacion(null);
    try {
      setCotizacion(await cotizarFotos(api, agenteId, todas.length));
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : t("We couldn't calculate how many credits it costs."));
    }
  }

  async function reconocer() {
    if (!sesion) return;
    setError(null);
    setTrabajando(true);
    setVista(null);
    let actuales = filas;
    let hechas = 0;
    for (const [i, foto] of fotos.entries()) {
      setAvance(t("Recognizing {i} of {length}…", { i: i + 1, length: fotos.length }));
      try {
        const archivo = await prepararFotoDeProducto(foto, i);
        const fila = await subirFoto(sesion, agenteId, archivo);
        actuales = [...actuales, filaDesdeFoto(fila, siguienteNumero(actuales))];
        hechas += 1;
        setFilas(actuales);
      } catch (e) {
        if (e instanceof ErrorDeFoto && e.code === "plan_limit_creditos") {
          setError(t("You don't have enough credit left this month: {hechas} of {length} photos were recognized. You can confirm the ones already done.", { hechas, length: fotos.length }));
          break;
        }
        setError(e instanceof Error ? t("Photo {i}: {message}", { i: i + 1, message: e.message }) : t("We couldn't recognize photo {i}.", { i: i + 1 }));
      }
    }
    setFotos([]);
    setCotizacion(null);
    setAvance(null);
    setTrabajando(false);
  }

  function cambiar(nuevas: FilaEditable[]) {
    setFilas(nuevas);
    setVista(null);
  }

  async function revisar() {
    setError(null);
    setTrabajando(true);
    try {
      setVista(await validarPrecarga(api, agenteId, filas));
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : t("The connection dropped. Try again."));
    } finally {
      setTrabajando(false);
    }
  }

  async function confirmar(soloValidas: boolean) {
    setError(null);
    setTrabajando(true);
    try {
      const hecha = await confirmarPrecarga(api, agenteId, filas, soloValidas);
      const partes = [(hecha.creadas === 1 ? t("Done: {creadas} product imported", { creadas: hecha.creadas }) : t("Done: {creadas} products imported", { creadas: hecha.creadas }))];
      if (hecha.existentes > 0) partes.push(hecha.existentes === 1 ? t("{existentes} already existed", { existentes: hecha.existentes }) : t("{existentes} already existed||existian", { existentes: hecha.existentes }));
      onCargado({ registros: registrosDesdeFilas(filas), resumen: `${partes.join("; ")}.` });
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : t("The connection dropped. Try again."));
    } finally {
      setTrabajando(false);
    }
  }

  const columnas = plantilla ? columnasVisibles(plantilla) : [];
  const obligatorias = new Set(plantilla?.columnas.filter((col) => col.obligatoria).map((col) => col.nombre) ?? []);
  const hayErrores = (vista?.errores_total ?? 0) > 0;
  const nuevas = vista?.nuevas ?? 0;

  return (
    <View style={styles.bloque} testID="paso-datos">
      <Text style={[shType.body, { color: c.textMuted }]}>
        {t("Your agent was created as a draft. Load data into it to test it, or continue without loading anything and do it later.")}
      </Text>

      {opciones.length > 0 ? (
        <RadioGroup
          label={t("How to load the data")}
          testID="datos-modo"
          value={modo ?? undefined}
          disabled={trabajando}
          onValueChange={(v) => {
            setModo(v as Modo);
            setError(null);
          }}
          options={opciones}
        />
      ) : (
        <Text style={[shType.body, { color: c.textMuted }]}>{t("This agent has no data to load from the app.")}</Text>
      )}
      {plantilla ? (
        <Text style={[shType.caption, { color: c.textMuted }]}>
          {t("Do you have your list in Excel or CSV? Import it from the web panel: we recognize your columns.")}
        </Text>
      ) : null}

      {modo === "generar" && prueba && (
        <View style={styles.bloque}>
          {prueba.lote ? (
            <Text style={[shType.caption, { color: c.textMuted }]}>{t("It already had test data: it's replaced with the new data.")}</Text>
          ) : null}
          <Button onPress={generar} loading={trabajando} disabled={trabajando} testID="datos-generar">
            {t("Generate test data")}
          </Button>
        </View>
      )}

      {modo === "fotos" && plantilla && (
        <View style={styles.bloque}>
          <View style={styles.fila}>
            <Button variant="secondary" onPress={() => agregar("camara")} disabled={trabajando} testID="fotos-camara">
              {t("Take photo")}
            </Button>
            <Button variant="secondary" onPress={() => agregar("galeria")} disabled={trabajando} testID="fotos-galeria">
              {t("Choose from gallery")}
            </Button>
          </View>
          {fotos.length > 0 && (
            <View style={[styles.caja, { borderColor: c.border }]} testID="fotos-cotizacion">
              <Text style={[shType.body, { color: c.text }]}>
                {fotos.length === 1 ? t("{length} photo selected", { length: fotos.length }) : t("{length} photos selected", { length: fotos.length })}
              </Text>
              {cotizacion ? (
                <>
                  <Text style={[shType.body, { color: c.textMuted }]}>{textoDeCotizacion(cotizacion)}</Text>
                  {!cotizacion.alcanza ? (
                    <Text style={[shType.body, { color: tonos.warning.fg }]}>
                      {t("This month's credit isn't enough for all of them. Remove photos or check your plan and usage.")}
                    </Text>
                  ) : null}
                </>
              ) : (
                <ActivityIndicator />
              )}
              <Button
                onPress={reconocer}
                loading={trabajando}
                disabled={trabajando || !cotizacion || !cotizacion.alcanza}
                testID="fotos-reconocer"
              >
                {cotizacion
                  ? (fotos.length === 1 ? cotizacion.creditos === 1 ? t("Recognize {length} photo for {creditos} credit", { length: fotos.length, creditos: cotizacion.creditos }) : t("Recognize {length} photo for {creditos} credits", { length: fotos.length, creditos: cotizacion.creditos }) : cotizacion.creditos === 1 ? t("Recognize {length} photos for {creditos} credit", { length: fotos.length, creditos: cotizacion.creditos }) : t("Recognize {length} photos for {creditos} credits", { length: fotos.length, creditos: cotizacion.creditos }))
                  : t("Recognize photos")}
              </Button>
              <Button
                variant="ghost"
                onPress={() => {
                  setFotos([]);
                  setCotizacion(null);
                }}
                disabled={trabajando}
              >
                {t("Remove the photos")}
              </Button>
            </View>
          )}
          {avance ? <Text style={[shType.caption, { color: c.textMuted }]}>{avance}</Text> : null}
        </View>
      )}

      {error ? (
        <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert" testID="datos-error">
          {error}
        </Text>
      ) : null}

      {filas.length > 0 && (
        <View style={styles.bloque} testID="precarga">
          {filas.map((f) => {
            const errores = erroresDeLaFila(vista, f.fila);
            return (
              <View key={f.fila} style={[styles.caja, { borderColor: errores.length ? tonos.danger.border : c.border }]}>
                <View style={styles.fila}>
                  {f.imagenUrl ? (
                    <Image
                      source={{ uri: f.imagenUrl }}
                      style={styles.miniatura}
                      accessibilityLabel={t("Photo of {nombre}", { nombre: f.valores.nombre || t("product") })}
                    />
                  ) : null}
                  <Text style={[shType.caption, { color: c.textMuted, flex: 1 }]}>{t("Product {fila}", { fila: f.fila - 1 })}</Text>
                  <IconButton
                    icon="delete-outline"
                    label={t("Remove product {fila}", { fila: f.fila - 1 })}
                    onPress={() => cambiar(quitarFila(filas, f.fila))}
                    disabled={trabajando}
                  />
                </View>
                {columnas.map((col) => {
                  const errorCelda = errores.find((e) => e.columna === col);
                  return (
                    <Field
                      key={col}
                      label={`${col}${obligatorias.has(col) ? " *" : ""}`}
                      error={errorCelda?.mensaje}
                    >
                      <TextField
                        testID={`precarga-${f.fila}-${col}`}
                        value={f.valores[col] ?? ""}
                        disabled={trabajando}
                        onChangeText={(v) => cambiar(editarCelda(filas, f.fila, col, v))}
                      />
                      {f.inferidas.includes(col) ? <Badge label={t("AI")} tone="accent" /> : null}
                    </Field>
                  );
                })}
                {errores
                  .filter((e) => !e.columna || !columnas.includes(e.columna))
                  .map((e, i) => (
                    <Text key={i} style={[shType.caption, { color: tonos.danger.fg }]}>
                      {e.mensaje}
                    </Text>
                  ))}
              </View>
            );
          })}
          {vista ? (
            <Text style={[shType.body, { color: c.textMuted }]} testID="precarga-resumen">
              {vista.total_filas === 1 ? t("{total_filas} product: {nuevas} new, {existentes} already existed, and {con_errores} with errors.", { total_filas: vista.total_filas, nuevas: vista.nuevas, existentes: vista.existentes, con_errores: vista.con_errores }) : t("{total_filas} products: {nuevas} new, {existentes} already existed, and {con_errores} with errors.", { total_filas: vista.total_filas, nuevas: vista.nuevas, existentes: vista.existentes, con_errores: vista.con_errores })}
            </Text>
          ) : null}
          {!vista ? (
            <Button onPress={revisar} loading={trabajando} disabled={trabajando} testID="precarga-revisar">
              {filas.length === 1 ? t("Review {length} product", { length: filas.length }) : t("Review {length} products", { length: filas.length })}
            </Button>
          ) : hayErrores ? (
            <Button onPress={() => confirmar(true)} loading={trabajando} disabled={trabajando || nuevas === 0} testID="precarga-confirmar">
              {t("Import only the {nuevas} valid ones", { nuevas })}
            </Button>
          ) : (
            <Button onPress={() => confirmar(false)} loading={trabajando} disabled={trabajando || nuevas === 0} testID="precarga-confirmar">
              {nuevas === 0 ? t("There are no new products") : t("Confirm and import {nuevas}", { nuevas })}
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloque: { gap: shSpace["3"] },
  fila: { flexDirection: "row", alignItems: "center", gap: shSpace["2"], flexWrap: "wrap" },
  caja: { borderWidth: 1, borderRadius: 8, padding: shSpace["3"], gap: shSpace["2"] },
  miniatura: { width: 56, height: 56, borderRadius: 6 },
});
