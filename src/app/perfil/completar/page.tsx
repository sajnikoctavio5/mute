"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Loader2, LogOut, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate, readNext } from "@/components/auth/account-gate";
import { AvatarCropper } from "@/components/forms/avatar-cropper";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { ChipButton } from "@/components/mute/tag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { friendlyError, GENRES } from "@/lib/format";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { publicUrl, supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLES: { value: NonNullable<Profile["role"]>; label: string; hint: string }[] = [
  { value: "productor", label: "Productor", hint: "Hago beats" },
  { value: "artista", label: "Artista", hint: "Canto / rapeo" },
  { value: "ambos", label: "Las dos", hint: "Hago de todo" },
];

const USERNAME_RE = /^[a-z0-9_.]{3,24}$/;

/** "Octa Beats!" → "octa_beats" */
function suggestUsername(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.]/g, "")
    .slice(0, 24);
}

/** Acepta "@usuario", "instagram.com/usuario" o "usuario" y guarda solo el usuario. */
function cleanInstagram(s: string) {
  return s.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
}

export default function CompletarPerfilPage() {
  const router = useRouter();
  const { session, me, ready, refreshMe, signOut } = useAccountGate();
  const uid = session?.user.id;
  const isNew = ready && !!session && !me;

  const [role, setRole] = useState<Profile["role"]>(null);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [styles, setStyles] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [spotify, setSpotify] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [newAvatar, setNewAvatar] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const filled = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Sin sesión no hay nada que completar.
  useEffect(() => {
    if (ready && !session) router.replace("/entrar");
  }, [ready, session, router]);

  // Carga los datos actuales (o sugiere a partir de la cuenta de Google).
  useEffect(() => {
    if (!ready || !session || filled.current) return;
    filled.current = true;
    if (me) {
      setRole(me.role);
      setDisplayName(me.display_name ?? "");
      setUsername(me.username);
      setStyles(me.styles ?? []);
      setBio(me.bio ?? "");
      setInstagram(me.instagram ?? "");
      setWhatsapp(me.whatsapp ?? "");
      setSpotify(me.spotify ?? "");
      setAvatarUrl(me.avatar_url);
      void supabase.rpc("my_city").then(({ data }) => typeof data === "string" && setCity(data));
    } else {
      const meta = session.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string };
      const name = meta.full_name || meta.name || "";
      setDisplayName(name.slice(0, 40));
      setUsername(suggestUsername(name || session.user.email?.split("@")[0] || ""));
      if (meta.avatar_url) setAvatarUrl(meta.avatar_url);
    }
  }, [ready, session, me]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pickFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Elegí una imagen.");
    setCropSrc(URL.createObjectURL(file));
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!role) e.role = "Elegí qué hacés.";
    if (!displayName.trim()) e.displayName = "Poné tu nombre o AKA.";
    if (!USERNAME_RE.test(username)) e.username = "De 3 a 24 caracteres: minúsculas, números, punto o guion bajo.";
    if (bio.length > 280) e.bio = "Máximo 280 caracteres.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!uid || !validate()) return;
    setBusy(true);
    try {
      let nextAvatar = avatarUrl;
      if (newAvatar) {
        const path = await uploadOwnFile("covers", uid, newAvatar, {
          ext: "jpg",
          prefix: "avatar-",
          contentType: "image/jpeg",
        });
        nextAvatar = publicUrl("covers", path);
      }
      const row = {
        role,
        display_name: displayName.trim(),
        username,
        city: city.trim() || null,
        styles,
        bio: bio.trim() || null,
        avatar_url: nextAvatar,
        instagram: cleanInstagram(instagram) || null,
        whatsapp: whatsapp.replace(/[^\d+]/g, "") || null,
        spotify: spotify.trim() || null,
      };
      // Sin .select(): la respuesta traería city, que es privada.
      const { error } = me
        ? await supabase.from("profiles").update(row).eq("id", uid)
        : await supabase.from("profiles").insert({ id: uid, ...row });
      if (error) throw error;
      if (newAvatar && me?.avatar_url && me.avatar_url !== nextAvatar) await removeOwnFile("covers", me.avatar_url, uid);
      await refreshMe();
      toast.success(me ? "Perfil actualizado." : "¡Listo! Ya sos parte de MUTE.");
      // Si venías de publicar algo (un tema, un posteo), volvés ahí.
      router.replace(readNext() ?? `/u/${username}`);
    } catch (err) {
      const msg = friendlyError(err);
      if (msg.includes("usuario")) setErrors({ username: msg });
      else toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    await signOut();
    toast.success("Tu cuenta se borró. Gracias por haber pasado.");
    router.replace("/");
  }

  if (!ready || !session) {
    return (
      <>
        <TopBar back right={<span className="size-10" />} />
        <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-gutter pt-6">
          <Skeleton className="h-12 w-2/3 bg-card" />
          <Skeleton className="h-64 w-full bg-card" />
        </main>
      </>
    );
  }

  const shownAvatar = preview ?? avatarUrl;

  return (
    <>
      <TopBar back={!isNew} title={isNew ? "Paso final" : "Editar perfil"} right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-10 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            {isNew ? (
              <>
                Armá tu <span className="text-primary">perfil</span>
              </>
            ) : (
              <>
                Editar <span className="text-primary">perfil</span>
              </>
            )}
          </h1>
          {isNew && <p className="text-lead text-muted-foreground">Así te encuentran productores y cantantes de la escena.</p>}
        </header>

        <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
          {/* Foto */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="group relative size-24 shrink-0 overflow-hidden rounded-full border border-border bg-elevated"
              aria-label="Cambiar foto de perfil"
            >
              {shownAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownAvatar} alt="" className="size-full object-cover" />
              ) : (
                <span className="font-display-expanded flex size-full items-center justify-center text-2xl text-muted-foreground">
                  {(displayName || username || "?").slice(0, 2)}
                </span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera className="size-5" strokeWidth={1.5} />
              </span>
            </button>
            <div className="flex flex-col items-start gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                <Camera strokeWidth={1.5} /> {shownAvatar ? "Cambiar foto" : "Subir foto"}
              </Button>
              <span className="text-xs text-muted-foreground">JPG o PNG. La recortás en círculo.</span>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          <Field label="¿Qué hacés?" error={errors.role}>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Rol">
              {ROLES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  role="radio"
                  aria-checked={role === r.value}
                  onClick={() => setRole(r.value)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-md border px-3 py-3 text-left transition-colors",
                    role === r.value ? "border-primary bg-primary/10" : "border-border bg-card hover:border-wave",
                  )}
                >
                  <span className="text-sm font-semibold">{r.label}</span>
                  <span className="text-xs text-muted-foreground">{r.hint}</span>
                </button>
              ))}
            </div>
          </Field>

          <Field label="Nombre o AKA" htmlFor="display_name" error={errors.displayName}>
            <Input
              id="display_name"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputClass}
            />
          </Field>

          <Field
            label="Usuario"
            htmlFor="username"
            error={errors.username}
            hint={<span className="data">mute.app/u/{username || "tu_usuario"}</span>}
          >
            <div className="relative">
              <span className="data pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">@</span>
              <Input
                id="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
                className={cn(inputClass, "data pl-7")}
              />
            </div>
          </Field>

          <Field
            label="Ciudad"
            htmlFor="city"
            optional
            hint="Privada: no se muestra en tu perfil. Solo sirve para que te encuentren al buscar por ciudad."
          >
            <div className="relative">
              <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
              <Input
                id="city"
                maxLength={60}
                placeholder="Ej.: Rosario"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={cn(inputClass, "pl-9")}
              />
            </div>
          </Field>

          <Field label="Estilos" optional hint="Tocá los que hacés o escuchás.">
            <div className="flex flex-wrap gap-1.5">
              {GENRES.filter((g) => g !== "Otro").map((g) => {
                const on = styles.includes(g);
                return (
                  <ChipButton
                    key={g}
                    active={on}
                    onClick={() => setStyles((s) => (on ? s.filter((x) => x !== g) : [...s, g]))}
                  >
                    {g}
                  </ChipButton>
                );
              })}
            </div>
          </Field>

          <Field label="Bio" htmlFor="bio" optional error={errors.bio} hint={<span className="data">{bio.length}/280</span>}>
            <Textarea
              id="bio"
              maxLength={280}
              placeholder="Contá en dos líneas qué hacés y qué buscás."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={textareaClass}
            />
          </Field>

          <fieldset className="flex flex-col gap-5">
            <legend className="mb-5 text-subtitle font-semibold">Contacto</legend>
            <p className="-mt-3 text-sm text-muted-foreground">Lo ven solo las personas con cuenta, cuando tocan “Contactar”.</p>
            <Field label="Instagram" htmlFor="instagram" optional>
              <Input
                id="instagram"
                autoCapitalize="none"
                maxLength={60}
                placeholder="@tuusuario"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="WhatsApp" htmlFor="whatsapp" optional hint="Con código de país, ej.: +54 9 341 555 1234">
              <Input
                id="whatsapp"
                type="tel"
                inputMode="tel"
                maxLength={30}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className={cn(inputClass, "data")}
              />
            </Field>
            <Field label="Spotify" htmlFor="spotify" optional>
              <Input
                id="spotify"
                type="url"
                autoCapitalize="none"
                maxLength={200}
                placeholder="Link a tu perfil de artista"
                value={spotify}
                onChange={(e) => setSpotify(e.target.value)}
                className={inputClass}
              />
            </Field>
          </fieldset>

          <Button type="submit" size="lg" disabled={busy} className="sticky bottom-[calc(var(--nav-h)+1rem)] z-10">
            {busy && <Loader2 className="animate-spin" />}
            {isNew ? "Crear perfil" : "Guardar cambios"}
          </Button>
        </form>

        <section className="flex flex-col gap-3 border-t border-border pt-8">
          <span className="section-label">Cuenta</span>
          <p className="data text-sm text-muted-foreground">{session.user.email}</p>
          <div className="flex flex-col gap-2">
            {!isNew && (
              <Button variant="outline" onClick={() => router.push("/clave")}>
                Cambiar contraseña
              </Button>
            )}
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                router.replace("/");
              }}
            >
              <LogOut strokeWidth={1.5} /> Salir
            </Button>
            {!isNew && (
              <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 strokeWidth={1.5} /> Borrar mi cuenta
              </Button>
            )}
          </div>
        </section>
      </main>

      <AvatarCropper
        src={cropSrc}
        onCancel={() => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
        }}
        onDone={(blob) => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
          setNewAvatar(blob);
          setPreview(URL.createObjectURL(blob));
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        title="¿Borrar tu cuenta?"
        description="Se borran tu perfil, tus temas, comentarios y posteos. No se puede deshacer."
        confirmLabel="Borrar todo"
        onConfirm={deleteAccount}
      />
    </>
  );
}
