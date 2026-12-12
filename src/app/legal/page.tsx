import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { TopBar } from "@/components/layout/top-bar";

export const metadata: Metadata = { title: "Términos y privacidad" };

function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-6">
      <h2 className="flex items-baseline gap-3 text-subtitle font-semibold">
        <span className="data text-sm text-primary">{n}</span> {title}
      </h2>
      <div className="flex flex-col gap-3 text-[0.9375rem] leading-relaxed text-chip">{children}</div>
    </section>
  );
}

/*
  BORRADOR: falta la revisión legal (Kanban T010 / T083) y un mail de contacto propio.
  No es asesoramiento legal.
*/
export default function LegalPage() {
  return (
    <>
      <TopBar back title="Legal" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Términos y <span className="text-primary">privacidad</span>
          </h1>
          <p className="rounded-md border border-border px-4 py-3 text-sm text-muted-foreground">
            <span className="section-label mr-2 text-primary">Borrador</span>
            Estos textos todavía están en revisión. Mientras tanto, cualquier consulta mandala desde{" "}
            <Link href="/beta" className="text-chip underline underline-offset-4">
              Beta
            </Link>
            .
          </p>
        </header>

        <Section n="01" title="Qué es MUTE">
          <p>
            MUTE es una plataforma gratuita para que productores y cantantes de la escena under se escuchen, se den
            feedback y armen colaboraciones. Por ahora no se vende nada adentro de la app.
          </p>
        </Section>

        <Section n="02" title="Tu cuenta">
          <p>
            Para subir, comentar, calificar, seguir o contactar necesitás una cuenta. Sos responsable de lo que pasa con
            ella: no compartas tu contraseña. Podés borrar tu cuenta cuando quieras desde “Editar perfil”.
          </p>
        </Section>

        <Section n="03" title="Lo que subís es tuyo">
          <p>
            Los beats, temas, portadas y textos siguen siendo tuyos. Al subirlos nos das permiso para mostrarlos y
            reproducirlos dentro de MUTE (y en los links que compartas), solo para que funcione la plataforma.
          </p>
          <p>
            Solo subí material que hiciste vos o que tenés derecho a usar, samples incluidos. Si permitís la descarga de
            un tema, cualquiera lo va a poder bajar: pensalo antes de activarlo.
          </p>
          <p>
            Los acuerdos que hagas con otros usuarios (colaboraciones, uso de un beat, créditos) son entre ustedes. MUTE se
            ofrece “tal cual”: guardá siempre una copia de tus archivos.
          </p>
        </Section>

        <Section n="04" title="Buena onda">
          <p>No se permite:</p>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-primary">
            <li>subir material ajeno como propio;</li>
            <li>acosar, amenazar, discriminar o publicar contenido sexual explícito;</li>
            <li>spam, estafas o publicidad engañosa.</li>
          </ul>
          <p>
            Podés denunciar cualquier tema, posteo, comentario o perfil. Revisamos las denuncias y podemos borrar
            contenido o cuentas que no respeten estas reglas. También podés bloquear a alguien.
          </p>
        </Section>

        <Section n="05" title="Privacidad: qué datos guardamos">
          <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-primary">
            <li>Tu mail (para entrar). No se muestra a nadie.</li>
            <li>
              Tu perfil: nombre, usuario, foto, rol, estilos y bio son públicos. Tus redes (Instagram, WhatsApp, Spotify)
              las ven solo personas con cuenta cuando tocan “Contactar”.
            </li>
            <li>Tu ciudad es privada: no se muestra, solo sirve para que te encuentren al buscar por ciudad.</li>
            <li>Lo que hacés en la app: temas, likes, puntajes, comentarios, seguidos y reproducciones.</li>
            <li>Si mandás feedback, guardamos el tipo de celu y navegador, para poder arreglar errores.</li>
          </ul>
          <p>
            No vendemos tus datos. Usamos servicios de terceros para que la app funcione (base de datos y archivos en
            Supabase, alojamiento en Vercel, y Google si entrás con tu cuenta de Google). Estos proveedores pueden guardar
            los datos fuera de Argentina.
          </p>
          <p>
            Podés pedir ver, corregir o borrar tus datos en cualquier momento (Ley 25.326 de Protección de Datos
            Personales). Borrar tu cuenta elimina tu perfil y lo que publicaste.
          </p>
        </Section>

        <Section n="06" title="Temas guardados sin conexión">
          <p>
            Cuando guardás un tema sin conexión, el mp3 se guarda en tu celu, dentro del navegador. Es solo para
            escucharlo en MUTE; si borrás los datos del navegador, se borra.
          </p>
        </Section>

        <Section n="07" title="Cambios">
          <p>
            MUTE está en beta y estos términos pueden cambiar. Si el cambio es importante, te vamos a avisar dentro de la
            app. Ley aplicable: República Argentina.
          </p>
        </Section>

        <p className="data text-xs text-muted-foreground">Última actualización: diciembre 2026 · borrador</p>
      </main>
    </>
  );
}
