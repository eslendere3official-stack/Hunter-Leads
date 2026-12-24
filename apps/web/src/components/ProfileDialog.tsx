import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload, X } from 'lucide-react';
import type { BusinessKind, ConsultantProfile, Skill } from '@hunter-leads/shared';
import { businessKinds, kindInfo, readCv, skillInfo, skills } from '@hunter-leads/shared';
import { cvText } from '../lib/cv-file';

interface ProfileDialogProps {
  profile: ConsultantProfile | null;
  fallbackName: string;
  onClose: () => void;
  onSave: (profile: ConsultantProfile) => Promise<void>;
}

const toggle = <T,>(items: T[], item: T) =>
  items.includes(item) ? items.filter((current) => current !== item) : [...items, item];

export function ProfileDialog({ profile, fallbackName, onClose, onSave }: ProfileDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<ConsultantProfile>(
    profile ?? { displayName: fallbackName, skills: [], sectors: [], experience: '' },
  );
  const [step, setStep] = useState<'cv' | 'form'>(profile ? 'form' : 'cv');
  const [fromCv, setFromCv] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const useFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage('Leyendo tu CV…');
    try {
      const found = readCv(await cvText(file));
      const recognized = found.skills.length + found.sectors.length > 0;
      setDraft((current) => ({
        ...current,
        displayName: found.name || current.displayName,
        skills: recognized ? found.skills : current.skills,
        sectors: recognized ? found.sectors : current.sectors,
      }));
      setFromCv(recognized);
      setMessage(recognized ? '' : 'No reconocimos habilidades en tu CV. Elígelas aquí.');
      setStep('form');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos leer el archivo.');
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...draft, displayName: draft.displayName.trim() });
      onClose();
    } catch {
      setMessage('No pudimos guardar tu perfil. Inténtalo de nuevo.');
      setSaving(false);
    }
  };

  const title = step === 'cv' ? 'Empieza por tu CV' : fromCv ? 'Esto encontramos en tu CV' : 'Tu perfil';
  const complete =
    draft.displayName.trim().length >= 2 && draft.skills.length + draft.sectors.length > 0;

  return (
    <dialog
      aria-labelledby="profile-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      ref={dialog}
    >
      <header>
        <h2 id="profile-title">{title}</h2>
        <button aria-label="Cerrar" className="icon-button" onClick={onClose} type="button">
          <X size={20} />
        </button>
      </header>
      {step === 'cv' ? (
        <>
          <label
            className="drop"
            onDragOver={(event: DragEvent) => event.preventDefault()}
            onDrop={(event: DragEvent) => {
              event.preventDefault();
              void useFile(event.dataTransfer.files[0]);
            }}
          >
            <Upload aria-hidden size={26} />
            <b>Elige tu CV o suéltalo aquí</b>
            <span>PDF o texto, hasta 10 MB</span>
            <input
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={(event) => void useFile(event.target.files?.[0])}
              type="file"
            />
          </label>
          <p className="dialog-message" role="status">{message}</p>
          <button className="ghost" onClick={() => { setMessage(''); setStep('form'); }} type="button">
            Rellenar a mano
          </button>
          <p className="muted">
            Tu CV se lee en este navegador: no se envía ni se guarda. Solo guardamos lo que confirmes
            en el paso siguiente.
          </p>
        </>
      ) : (
        <>
          <p className="muted" role="status">
            {message || (fromCv ? 'Quita lo que no aplique y añade lo que falte.' : '')}
          </p>
          <label className="field">
            Nombre con el que firmas
            <input
              autoComplete="name"
              maxLength={80}
              onChange={(event) => setDraft({ ...draft, displayName: event.target.value })}
              value={draft.displayName}
            />
          </label>
          <h3>¿Qué sabes hacer?</h3>
          <div className="chips">
            {skills.map((skill: Skill) => (
              <button
                aria-pressed={draft.skills.includes(skill)}
                className="chip"
                key={skill}
                onClick={() => setDraft({ ...draft, skills: toggle(draft.skills, skill) })}
                type="button"
              >
                {skillInfo[skill].label}
              </button>
            ))}
          </div>
          <h3>¿Con qué negocios tienes experiencia?</h3>
          <div className="chips">
            {businessKinds.map((kind: BusinessKind) => (
              <button
                aria-pressed={draft.sectors.includes(kind)}
                className="chip"
                key={kind}
                onClick={() => setDraft({ ...draft, sectors: toggle(draft.sectors, kind) })}
                type="button"
              >
                {kindInfo[kind].plural}
              </button>
            ))}
          </div>
          <label className="field">
            Algo más que quieras contar (opcional)
            <textarea
              maxLength={1000}
              onChange={(event) => setDraft({ ...draft, experience: event.target.value })}
              placeholder="Por ejemplo: cinco años creando webs para clínicas."
              rows={3}
              value={draft.experience}
            />
          </label>
          <button className="primary" disabled={!complete || saving} onClick={() => void save()} type="button">
            {saving ? 'Guardando…' : 'Guardar perfil'}
          </button>
          <p className="muted">
            Al redactar una propuesta con IA, estos datos se envían a Google Gemini. Tu CV, no.
          </p>
          <button className="link" onClick={() => { setMessage(''); setStep('cv'); }} type="button">
            {fromCv ? 'Usar otro CV' : 'Rellenar con mi CV'}
          </button>
        </>
      )}
    </dialog>
  );
}
