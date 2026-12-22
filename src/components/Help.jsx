import { useState } from "react";
import { listMessage, ShareButtons } from "./MyId";
import Sheet, { PRIMARY, SOFT } from "./Sheet";
import Icon from "./Icon";

const P = ({ children }) => <p className="text-[15px] leading-relaxed text-ink/75 mb-3">{children}</p>;

const SendSteps = () => (
  <ol className="flex flex-col gap-2.5 mb-4 text-[15px] leading-snug text-ink/75">
    {[
      "Pulsa «Mandar por WhatsApp» y elige a quién.",
      "Esa persona abre el enlace y crea su usuario con un PIN.",
      "Tu lista le sale sola en Personas. Si quiere, te enseña la suya."
    ].map((t, i) => (
      <li key={t} className="flex gap-3 items-start">
        <span aria-hidden className="shrink-0 w-6 h-6 rounded-full bg-secondary/25 text-xs font-extrabold flex items-center justify-center">{i + 1}</span>
        {t}
      </li>
    ))}
  </ol>
);

// Se enseña una vez, al estrenar la cuenta
export function Intro({ code, onDone }) {
  const [step, setStep] = useState(0);
  const steps = [
    ["Apunta lo que te gustaría", "📝", (
      <P>Pulsa el botón + y escribe qué es. Si pegas el enlace de la tienda, la foto se pone sola.</P>
    )],
    ["Manda tu lista", "💌", (
      <>
        <SendSteps />
        <ShareButtons code={code} message={listMessage} />
      </>
    )],
    ["Mira las de tu gente", "👀", (
      <>
        <P>Abre el enlace que te pasen y su lista se quedará guardada en Personas.</P>
        <P>Si vas a regalar algo, pulsa «¡Lo pillo!». Lo verán los demás, para no repetir regalo. La persona que lo recibe, no.</P>
      </>
    )],
    ["En familia, haced un grupo", "👨‍👩‍👧‍👦", (
      <>
        <P>Se crea en Personas y se entra con un solo enlace. Cada uno ve las listas de los demás.</P>
        <P>También podéis apuntar ideas para alguien del grupo sin que esa persona las vea.</P>
        <P>Si te pierdes, pulsa Ayuda, arriba.</P>
      </>
    )]
  ];
  const [title, emoji, body] = steps[step];
  const last = step === steps.length - 1;
  return (
    <Sheet title={title} onClose={onDone}>
      <div className="text-6xl text-center mb-4" aria-hidden>{emoji}</div>
      <div className="min-h-[9.5rem]">{body}</div>
      <p className="text-center text-xs font-bold text-ink/50 my-3">{step + 1} de {steps.length}</p>
      <button className={PRIMARY} onClick={() => (last ? onDone() : setStep(step + 1))}>{last ? "Empezar" : "Siguiente"}</button>
      {step > 0
        ? <button className="mt-2 w-full text-sm font-bold text-ink/60 min-h-[44px]" onClick={() => setStep(step - 1)}>Atrás</button>
        : <button className="mt-2 w-full text-sm font-bold text-ink/60 min-h-[44px]" onClick={onDone}>Saltar</button>}
    </Sheet>
  );
}

export default function Help({ code, go, onIntro, onClose }) {
  const people = <button className={SOFT} onClick={() => go("people")}>Ir a Personas</button>;
  const topics = [
    ["Mandar mi lista a alguien", (
      <>
        <SendSteps />
        <ShareButtons code={code} message={listMessage} />
      </>
    )],
    ["Ver la lista de otra persona", (
      <>
        <P>Pídele su enlace y ábrelo. Si te ha dado un ID de 8 letras y números, ve a Personas y pulsa «Tengo un ID».</P>
        <P>Si esa persona ya ve la tuya, pulsa «Pedir la suya» en Personas. Le saldrá al abrir Wishy y decidirá si te la enseña.</P>
        {people}
      </>
    )],
    ["Que alguien deje de ver mi lista", (
      <>
        <P>En Personas, pulsa los tres puntos junto a su nombre y elige «Que deje de ver mi lista». Tu enlace cambia, para que no pueda volver a entrar con el antiguo.</P>
        <P>Si la ve por un grupo, tienes que salir del grupo, o sacar a esa persona si el grupo es tuyo.</P>
        {people}
      </>
    )],
    ["Hacer un grupo con mi familia", (
      <>
        <P>En Personas, pulsa «Crear grupo» y manda el enlace a los demás. Cada uno entra con su propio usuario y veis las listas de todos.</P>
        {people}
      </>
    )],
    ["Apuntar un regalo para alguien del grupo sin que lo vea", (
      <>
        <P>Pulsa + y, en «¿Para quién es?», elige a esa persona. Debajo eliges el grupo y te dice quién verá la idea.</P>
        <P>A quien va dirigida no le sale nada. Si otra persona se une después, tampoco ve lo anterior hasta que tú se lo enseñes.</P>
      </>
    )],
    ["¿Puedo ver lo que me van a regalar?", (
      <P>No, y los demás tampoco ven lo suyo. Si alguien pilla algo de tu lista o apunta una idea para ti, no te enteras.</P>
    )],
    ["No repetir un regalo o hacerlo entre varios", (
      <P>En la lista de la otra persona, pulsa «¡Lo pillo!» si lo regalas tú, o «Entre varios» para que se apunte más gente. Lo tendrás en Regalar.</P>
    )],
    ["Que un deseo lo vean solo algunas personas", (
      <P>Al añadirlo o editarlo, en «¿Quién lo ve?», elige «Solo quien yo elija». En «Quién ve qué» los repasas todos de una vez.</P>
    )],
    ["Tener Wishy como una app en el móvil", (
      <>
        <P>iPhone: en Safari, pulsa Compartir y «Añadir a pantalla de inicio».</P>
        <P>Android: en Chrome, abre el menú de los tres puntos y pulsa «Añadir a pantalla de inicio».</P>
      </>
    )],
    ["Mi sesión y mi PIN", (
      <>
        <P>Este dispositivo te recuerda hasta que cierres sesión. Para entrar con otro usuario, o si el dispositivo no es tuyo, toca tu nombre, arriba, y «Cambiar de usuario o cerrar sesión».</P>
        <P>No compartas tu PIN. Si crees que alguien lo sabe, cámbialo desde tu nombre.</P>
      </>
    )]
  ];
  return (
    <Sheet title="Ayuda" onClose={onClose}>
      <div className="flex flex-col gap-2 mb-4">
        {topics.map(([q, a]) => (
          <details key={q} name="ayuda" className="group bg-appbg rounded-bubble px-4">
            <summary className="flex items-center justify-between gap-3 min-h-[52px] py-2 font-extrabold cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              {q}<Icon name="down" size={16} className="text-ink/50 transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-4 [&_button]:bg-white">{a}</div>
          </details>
        ))}
      </div>
      <button className={`${SOFT} w-full`} onClick={onIntro}>Ver la introducción otra vez</button>
    </Sheet>
  );
}
