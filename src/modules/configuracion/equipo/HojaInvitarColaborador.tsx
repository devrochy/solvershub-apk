import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import {
  Button,
  CampoTelefono,
  Field,
  Icono,
  PasswordField,
  RadioGroup,
  Sheet,
  TextField,
  useKit,
} from "@shared/ui";
import {
  cargarPackRoles,
  crearColaborador,
  emailExiste,
  invitarPorCorreo,
  usernameDisponible,
  type PackRole,
} from "../api";
import {
  esLimiteDePlan,
  mensajeDeAlta,
  validarEmail,
  validarPassword,
  validarUsername,
} from "./dominio";
import { t } from "@/core/i18n";

type Paso = "email" | "perfil";
type EstadoUsername = "idle" | "checking" | "libre" | "ocupado" | "invalido";

interface OpcionRol {
  rol: string;
  packRoles: string[];
}

/**
 * Alta de colaborador en dos pasos, como el panel (D-SPEC-34): se escribe el
 * correo y, si la cuenta ya existe, se envía una invitación; si no, se crea el
 * perfil completo (nombre, teléfono, usuario, contraseña y rol).
 */
export function HojaInvitarColaborador({
  visible,
  api,
  esMaster,
  tenantName,
  onClose,
  onCreado,
}: {
  visible: boolean;
  api: ClienteAdmin;
  esMaster: boolean;
  tenantName?: string | null;
  onClose: () => void;
  onCreado: (mensaje: string) => void;
}) {
  const { c, tonos } = useKit();
  const [paso, setPaso] = useState<Paso>("email");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [existe, setExiste] = useState(false);
  const [verificando, setVerificando] = useState(false);

  const [nombre, setNombre] = useState("");
  const [username, setUsername] = useState("");
  const [estadoUsername, setEstadoUsername] = useState<EstadoUsername>("idle");
  const [password, setPassword] = useState("");
  const [telefono, setTelefono] = useState("");
  const [rol, setRol] = useState("colaborador");
  const [packRoles, setPackRoles] = useState<PackRole[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [limite, setLimite] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) return;
    let activo = true;
    cargarPackRoles(api)
      .then((roles) => {
        if (activo) setPackRoles(roles);
      })
      .catch(() => {
        if (activo) setPackRoles([]);
      });
    return () => {
      activo = false;
    };
  }, [visible, api]);

  useEffect(() => {
    if (!visible || paso !== "perfil" || existe) return;
    const limpio = username.trim();
    if (!limpio || validarUsername(limpio)) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      usernameDisponible(api, limpio)
        .then((libre) => setEstadoUsername(libre ? "libre" : "ocupado"))
        .catch(() => setEstadoUsername("idle"));
    }, 350);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [visible, paso, existe, username, api]);

  function cambiarUsername(valor: string) {
    setUsername(valor);
    const limpio = valor.trim();
    if (!limpio) {
      setEstadoUsername("idle");
      return;
    }
    if (validarUsername(limpio)) {
      setEstadoUsername("invalido");
      return;
    }
    setEstadoUsername("checking");
  }

  useEffect(() => {
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  function reiniciar() {
    setPaso("email");
    setEmail("");
    setEmailError(null);
    setExiste(false);
    setNombre("");
    setUsername("");
    setEstadoUsername("idle");
    setPassword("");
    setTelefono("");
    setRol("colaborador");
    setError(null);
    setLimite(null);
    setEnviando(false);
  }

  function cerrar() {
    reiniciar();
    onClose();
  }

  async function continuar() {
    const invalido = validarEmail(email);
    if (invalido) {
      setEmailError(invalido);
      return;
    }
    setEmailError(null);
    setError(null);
    setVerificando(true);
    try {
      setExiste(await emailExiste(api, email.trim()));
      setPaso("perfil");
    } catch {
      setEmailError(t("We couldn't verify the email. Try again."));
    } finally {
      setVerificando(false);
    }
  }

  function seleccionDeRol(valor: string): OpcionRol {
    if (valor === "master") return { rol: "master", packRoles: [] };
    if (valor.startsWith("pack:")) {
      return { rol: "colaborador", packRoles: [valor.slice("pack:".length)] };
    }
    return { rol: "colaborador", packRoles: [] };
  }

  async function enviar() {
    const rolElegido = seleccionDeRol(rol);
    setError(null);
    setLimite(null);

    if (!existe) {
      const errorNombre = nombre.trim() ? null : t("Enter the full name.");
      const errorUsuario = validarUsername(username) ?? (estadoUsername === "ocupado" ? t("That username is already taken.") : null);
      const errorPassword = validarPassword(password);
      if (errorNombre || errorUsuario || errorPassword) {
        setError(errorNombre ?? errorUsuario ?? errorPassword);
        return;
      }
    }

    setEnviando(true);
    try {
      if (existe) {
        await invitarPorCorreo(api, {
          email: email.trim(),
          role: rolElegido.rol,
          pack_roles: rolElegido.packRoles,
        });
        onCreado(t("Invitation sent."));
      } else {
        const res = await crearColaborador(api, {
          email: email.trim(),
          password,
          role: rolElegido.rol,
          username: username.trim(),
          nombre: nombre.trim(),
          telefono,
          pack_roles: rolElegido.packRoles,
        });
        onCreado(mensajeDeAlta(res.resultado));
      }
      cerrar();
    } catch (e) {
      if (e instanceof AdminApiError && esLimiteDePlan(e.code)) {
        setLimite(e.message || t("You've reached your plan's collaborator limit."));
      } else {
        setError(e instanceof Error && e.message ? e.message : t("We couldn't save. Check the details."));
      }
    } finally {
      setEnviando(false);
    }
  }

  const opcionesRol = [
    {
      value: "colaborador",
      label: t("Collaborator"),
      description: t("Manages the business according to their permissions"),
    },
    ...packRoles.map((p) => ({
      value: `pack:${p.value}`,
      label: p.label,
      description: t("Skill role from the pack"),
    })),
    ...(esMaster
      ? [
          {
            value: "master",
            label: "Master",
            description: t("Administers the platform"),
          },
        ]
      : []),
  ];

  const puedeEnviar =
    !enviando &&
    (existe ||
      (nombre.trim().length > 0 &&
        estadoUsername === "libre" &&
        password.length >= 8));

  return (
    <Sheet
      visible={visible}
      onClose={cerrar}
      title={t("New collaborator")}
      description={
        paso === "email"
          ? t("If the person already has an account, we invite them; if not, we create it.")
          : existe
            ? t("That email already has an account. Choose their role and send the invitation.")
            : tenantName
              ? t("The business is {tenantName}.", { tenantName })
              : t("Complete the collaborator's profile.")
      }
      testID="hoja-invitar"
      footer={
        <View style={styles.pie}>
          <View style={styles.pieBoton}>
            <Button
              variant="ghost"
              fullWidth
              onPress={() => {
                if (paso === "email") {
                  cerrar();
                } else {
                  setPaso("email");
                  setError(null);
                  setLimite(null);
                }
              }}
            >
              {paso === "email" ? t("Cancel") : t("Back")}
            </Button>
          </View>
          <View style={styles.pieBoton}>
            {paso === "email" ? (
              <Button
                testID="invitar-continuar"
                fullWidth
                loading={verificando}
                onPress={() => void continuar()}
              >
                {t("Continue")}
              </Button>
            ) : (
              <Button
                testID="invitar-enviar"
                fullWidth
                loading={enviando}
                disabled={!puedeEnviar}
                onPress={() => void enviar()}
              >
                {existe ? t("Send invitation") : t("Create collaborator")}
              </Button>
            )}
          </View>
        </View>
      }
    >
      <View style={styles.pasos}>
        <Text style={[shType.caption, { color: paso === "email" ? c.link : c.textMuted }]}>{t("1 · Email")}</Text>
        <Icono name="arrow-forward" size={14} color={c.textSoft} />
        <Text style={[shType.caption, { color: paso === "perfil" ? c.link : c.textMuted }]}>
          {existe ? t("2 · Invitation") : t("2 · Profile")}
        </Text>
      </View>

      {paso === "email" ? (
        <>
          <Field
            label={t("Email")}
            required
            error={emailError}
            hint={t("They'll use this email to sign in to the panel.")}
          >
            <TextField
              testID="invitar-email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              placeholder="ana@correo.com"
            />
          </Field>
        </>
      ) : (
        <>
          {existe ? (
            <View
              style={[
                styles.aviso,
                { backgroundColor: tonos.warning.bg, borderColor: tonos.warning.border },
              ]}
            >
              <Icono name="mail" size={18} color={tonos.warning.fg} />
              <Text style={[shType.dense, styles.avisoTexto, { color: tonos.warning.fg }]}>
                {t("An account with this email already exists. We'll send them an invitation to join your business.")}
              </Text>
            </View>
          ) : (
            <>
              <Field label={t("Full name")} required>
                <TextField
                  testID="invitar-nombre"
                  value={nombre}
                  onChangeText={setNombre}
                  autoComplete="name"
                  placeholder={t("First and last name")}
                />
              </Field>
              <Field label={t("Phone")} hint={t("With country code; it's optional.")}>
                <CampoTelefono valor={telefono} onChange={setTelefono} testID="invitar-telefono" />
              </Field>
            </>
          )}

          <View style={styles.campoRol}>
            <Text style={[shType.label, { color: c.text }]}>{t("Role")}</Text>
            <RadioGroup
              label={t("Role")}
              options={opcionesRol}
              value={rol}
              onValueChange={setRol}
              testID="invitar-rol"
            />
          </View>

          {!existe ? (
            <>
              <Field
                label={t("Username")}
                required
                hint={t("Unique, with no spaces.")}
                error={
                  estadoUsername === "ocupado"
                    ? t("That username is already taken.")
                    : estadoUsername === "invalido"
                      ? t("At least 3 characters: letters, numbers, periods, hyphens.")
                      : undefined
                }
              >
                <View>
                  <TextField
                    testID="invitar-username"
                    value={username}
                    onChangeText={cambiarUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="ana.perez"
                    style={styles.campoConIcono}
                  />
                  <View style={styles.iconoEstado}>
                    {estadoUsername === "checking" ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
                    {estadoUsername === "libre" ? (
                      <Icono name="check-circle" size={18} color={tonos.success.fg} />
                    ) : null}
                    {estadoUsername === "ocupado" ? (
                      <Icono name="cancel" size={18} color={tonos.danger.fg} />
                    ) : null}
                  </View>
                </View>
                {estadoUsername === "libre" ? (
                  <Text style={[shType.caption, { color: tonos.success.fg }]}>{t("Available")}</Text>
                ) : null}
              </Field>
              <Field label={t("Password||contrasena")} required hint={t("At least 8 characters.")}>
                <PasswordField
                  testID="invitar-password"
                  value={password}
                  onChangeText={setPassword}
                  autoComplete="new-password"
                  placeholder={t("At least 8 characters")}
                />
              </Field>
            </>
          ) : null}

          {limite ? (
            <View
              testID="invitar-limite"
              style={[styles.aviso, { backgroundColor: tonos.warning.bg, borderColor: tonos.warning.border }]}
            >
              <Icono name="info-outline" size={18} color={tonos.warning.fg} />
              <Text style={[shType.dense, styles.avisoTexto, { color: tonos.warning.fg }]}>{limite}</Text>
            </View>
          ) : null}

          {error ? (
            <Text
              testID="invitar-error"
              accessibilityLiveRegion="polite"
              style={[shType.dense, { color: tonos.danger.fg }]}
            >
              {error}
            </Text>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pasos: {
    flexDirection: "row",
    alignItems: "center",
    gap: shSpace[2],
  },
  campoRol: { gap: shSpace[1] },
  campoConIcono: { paddingRight: 44 },
  iconoEstado: {
    position: "absolute",
    right: shSpace[3],
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  aviso: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: shSpace[2],
    borderWidth: 1,
    borderRadius: shRadius.sm,
    padding: shSpace[3],
  },
  avisoTexto: { flex: 1 },
  pie: {
    flexDirection: "row",
    gap: shSpace[2],
    flex: 1,
  },
  pieBoton: { flex: 1 },
});
