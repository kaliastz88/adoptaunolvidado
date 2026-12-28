// =============================================================================
// Panel → «Salud»: seguimiento de vacunas, desparasitación, esterilización y
// revisiones de cada perrito (pedido de las fundadoras, diciembre 2026).
//
// Lo importante es la lista de PENDIENTES: lo que ya se venció y lo que toca en
// las próximas semanas, con un botón que abre WhatsApp con el recordatorio ya
// escrito para la familia adoptante o el hogar temporal.
//
// Sobre los mensajes AUTOMÁTICOS: mandar WhatsApp sin que nadie presione nada
// requiere la API oficial de WhatsApp Business (cuenta verificada por Meta,
// plantillas aprobadas y costo por mensaje). Mientras tanto, el recordatorio
// es de un clic: el mensaje va listo y solo hay que darle enviar.
// =============================================================================

const TIPOS_CUIDADO = ['Vacuna', 'Desparasitación', 'Esterilización', 'Revisión', 'Otro'];
const ICONO_CUIDADO = { 'Vacuna': 'syringe', 'Desparasitación': 'pill', 'Esterilización': 'scissors', 'Revisión': 'stethoscope', 'Otro': 'clipboard-list' };
const DIAS_PROXIMOS = 30;
// Ejemplo del campo «Detalle» según el tipo, para que se entienda qué poner.
const EJEMPLO_DETALLE = {
  'Vacuna': 'Ej. Rabia, Séxtuple 2a dosis',
  'Desparasitación': 'Ej. Interna, externa, Bravecto…',
  'Esterilización': 'Ej. Clínica o veterinaria',
  'Revisión': 'Ej. Chequeo general, rayos X…',
  'Otro': '¿Qué fue?',
};
// La esterilización se hace una sola vez: si ya tiene fecha, no hay próxima.
function esUnicaVez(tipo, fecha) { return tipo === 'Esterilización' && !!fecha; }

// Texto de estado de un registro: «Aplicada: … · Próxima: …», o «no se repite».
function lineaEstado(r) {
  const partes = [];
  partes.push(r.fecha ? `Aplicada: ${window.fechaLegible(r.fecha)}` : 'Sin aplicar todavía');
  if (r.proxima) partes.push(`Próxima: ${window.fechaLegible(r.proxima)}${r.completado ? ' (atendida)' : ''}`);
  return partes.join(' · ');
}

function hoyISO() { return new Date().toISOString().slice(0, 10); }
function sumarDias(iso, dias) {
  const d = new Date((iso || hoyISO()) + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}
function diasHasta(iso) {
  if (!iso) return null;
  return Math.round((new Date(iso + 'T12:00:00') - new Date(hoyISO() + 'T12:00:00')) / 86400000);
}

// A quién recordarle: si el perrito fue adoptado, la familia de su solicitud
// aprobada. Si no, nadie por defecto (se escribe a mano el hogar temporal).
function contactoSugerido(animal, solicitudes) {
  if (!animal) return { nombre: '', telefono: '' };
  const aprobada = (solicitudes || []).find((s) => s.animal_id === animal.id && s.estado === 'aprobada');
  return aprobada ? { nombre: aprobada.nombre, telefono: aprobada.telefono } : { nombre: '', telefono: '' };
}

function mensajeRecordatorio(c, animal) {
  const quien = c.contacto_nombre ? c.contacto_nombre.split(' ')[0] : '';
  const que = c.tipo === 'Otro' ? (c.descripcion || 'su cuidado') : `su ${c.tipo.toLowerCase()}${c.descripcion ? ` (${c.descripcion})` : ''}`;
  const cuando = c.proxima ? ` el ${window.fechaLegible(c.proxima)}` : '';
  return `¡Hola${quien ? ' ' + quien : ''}! Te saluda el equipo de Adopta un Olvidado 🐾\n\n`
    + `Te recordamos que a ${animal ? animal.name : 'tu perrito'} le toca ${que}${cuando}.\n\n`
    + `¿Nos avisas cuando quede listo? Si tienes cualquier duda, aquí estamos. ¡Gracias por cuidarle tan bien!`;
}

function cuidadoVacio(animal, solicitudes) {
  const c = contactoSugerido(animal, solicitudes);
  return {
    id: null, animal_id: animal ? animal.id : '', tipo: 'Vacuna', descripcion: '',
    fecha: hoyISO(), proxima: '', completado: false,
    contacto_nombre: c.nombre, contacto_telefono: c.telefono, notas: '',
  };
}

function CuidadoFormModal({ form, setForm, animales, solicitudes, onClose, onGuardado }) {
  const { Modal, Input, Select, Button } = window.AdoptaUnOlvidadoDesignSystem_167478;
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState('');
  if (!form) return null;
  const set = (c, v) => setForm((f) => ({ ...f, [c]: v }));
  const ordenados = animales.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));

  function elegirAnimal(id) {
    const animal = animales.find((a) => a.id === id);
    const c = contactoSugerido(animal, solicitudes);
    // Solo se rellena el contacto si está vacío: no se pisa lo que ya escribieron.
    setForm((f) => ({
      ...f, animal_id: id,
      contacto_nombre: f.contacto_nombre || c.nombre,
      contacto_telefono: f.contacto_telefono || c.telefono,
    }));
  }

  async function guardar() {
    if (!form.animal_id) return setError('Elige a qué perrito corresponde.');
    if (!form.fecha && !form.proxima) return setError('Pon la fecha en que se aplicó, la próxima fecha, o las dos.');
    setGuardando(true); setError('');
    try { await window.db.guardarCuidado(esUnicaVez(form.tipo, form.fecha) ? { ...form, proxima: '' } : form); onGuardado(); }
    catch (e) { setError(/health_records/.test(e.message) ? 'Falta crear la tabla de salud: corre supabase/evolutivos-diciembre.sql en Supabase.' : e.message); }
    finally { setGuardando(false); }
  }

  const campoFecha = (campo, etiqueta, ayuda) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 150 }}>
      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>{etiqueta}</span>
      <input type="date" value={form[campo] || ''} onChange={(e) => set(campo, e.target.value)}
        style={{ font: 'var(--font-body-base)', fontFamily: 'var(--font-body)', padding: '11px 14px', borderRadius: 'var(--radius-input)', border: '1.5px solid var(--border-default)', background: '#fff', color: 'var(--text-primary)' }} />
      {ayuda ? <span style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)' }}>{ayuda}</span> : null}
    </label>
  );

  const atajo = (texto, dias) => (
    <button type="button" onClick={() => set('proxima', sumarDias(form.fecha || hoyISO(), dias))} style={{
      border: '1px solid var(--border-default)', background: '#fff', borderRadius: 999, padding: '4px 10px',
      fontSize: 'var(--text-2xs)', fontWeight: 600, color: 'var(--action-primary)', cursor: 'pointer', fontFamily: 'var(--font-body)',
    }}>{texto}</button>
  );

  return (
    <Modal open onClose={onClose} title={form.id ? 'Editar cuidado' : 'Registrar cuidado'}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '64vh', overflowY: 'auto', paddingRight: 4 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>Perrito</span>
          <select value={form.animal_id} onChange={(e) => elegirAnimal(e.target.value)}
            style={{ font: 'var(--font-body-base)', fontFamily: 'var(--font-body)', padding: '11px 14px', borderRadius: 'var(--radius-input)', border: '1.5px solid var(--border-default)', background: '#fff' }}>
            <option value="">Elige uno…</option>
            {ordenados.map((a) => <option key={a.id} value={a.id}>{a.name}{a.status === 'Adoptado' ? ' (adoptado)' : ''}</option>)}
          </select>
        </label>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 150 }}>
            <Select label="Tipo" value={form.tipo} onChange={(e) => set('tipo', e.target.value)} options={TIPOS_CUIDADO} />
          </div>
          <div style={{ flex: 1.4, minWidth: 180 }}>
            <Input label="Detalle (opcional)" placeholder={EJEMPLO_DETALLE[form.tipo]} value={form.descripcion} onChange={(e) => set('descripcion', e.target.value)} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {campoFecha('fecha', 'Se aplicó el', 'Déjalo vacío si todavía no se aplica.')}
          {esUnicaVez(form.tipo, form.fecha) ? null : campoFecha('proxima', 'Próxima fecha (opcional)', 'Déjala vacía si no se repite.')}
        </div>
        {esUnicaVez(form.tipo, form.fecha) ? (
          <p style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)', margin: '-6px 0 0' }}>La esterilización se hace una sola vez: no lleva próxima fecha.</p>
        ) : (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: -6 }}>
          <span style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)', alignSelf: 'center' }}>Próxima:</span>
          <button type="button" onClick={() => set('proxima', '')} style={{
            border: `1px solid ${form.proxima ? 'var(--border-default)' : 'var(--action-primary)'}`, background: form.proxima ? '#fff' : 'var(--surface-brand-soft)', borderRadius: 999, padding: '4px 10px',
            fontSize: 'var(--text-2xs)', fontWeight: 600, color: 'var(--action-primary)', cursor: 'pointer', fontFamily: 'var(--font-body)',
          }}>No se repite</button>
          {atajo('3 semanas', 21)}{atajo('1 mes', 30)}{atajo('3 meses', 91)}{atajo('6 meses', 182)}{atajo('1 año', 365)}
        </div>
        )}
        <div style={{ background: 'var(--surface-alt)', borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-primary)' }}>¿A quién recordarle?</span>
          <span style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)', marginTop: -8 }}>
            Si el perrito tiene una solicitud de adopción aprobada, se llena solo con la familia. Si está en hogar temporal, escribe sus datos.
          </span>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 150 }}><Input label="Nombre de la persona" placeholder="Ej. Sofía Ramírez" value={form.contacto_nombre} onChange={(e) => set('contacto_nombre', e.target.value)} /></div>
            <div style={{ flex: 1, minWidth: 150 }}><Input label="WhatsApp" placeholder="55 1234 5678" value={form.contacto_telefono} onChange={(e) => set('contacto_telefono', e.target.value)} /></div>
          </div>
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>Notas (opcional)</span>
          <textarea value={form.notas} onChange={(e) => set('notas', e.target.value)} rows={2} maxLength={2000}
            placeholder="Veterinaria, lote de la vacuna, reacciones…"
            style={{ font: 'var(--font-body-base)', padding: '12px 16px', borderRadius: 'var(--radius-input)', border: '1.5px solid var(--border-default)', resize: 'vertical', fontFamily: 'var(--font-body)' }} />
        </label>
      </div>
      {error ? <div style={{ marginTop: 14, font: 'var(--font-body-sm)', color: 'var(--status-error)' }}>{error}</div> : null}
      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <Button variant="primary" icon="check" onClick={guardar} disabled={guardando} style={{ flex: 1 }}>
          {guardando ? 'Guardando...' : 'Guardar'}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={guardando}>Cancelar</Button>
      </div>
    </Modal>
  );
}

function SeccionSalud() {
  const { Button, Badge } = window.AdoptaUnOlvidadoDesignSystem_167478;
  const [cuidados, setCuidados] = React.useState([]);
  const [animales, setAnimales] = React.useState([]);
  const [solicitudes, setSolicitudes] = React.useState([]);
  const [cargando, setCargando] = React.useState(true);
  const [faltaTabla, setFaltaTabla] = React.useState(false);
  const [error, setError] = React.useState('');
  const [form, setForm] = React.useState(null);
  const [perroSel, setPerroSel] = React.useState('');
  const [ocupado, setOcupado] = React.useState('');

  React.useEffect(() => { window.lucide && window.lucide.createIcons(); });

  const recargar = React.useCallback(async () => {
    setCargando(true); setError('');
    const [c, a, s] = await Promise.allSettled([window.db.listCuidados(), window.db.listAnimals(), window.db.listSolicitudes()]);
    if (c.status === 'fulfilled') { setCuidados(c.value); setFaltaTabla(false); }
    else { setCuidados([]); setFaltaTabla(/health_records/.test(c.reason.message)); if (!/health_records/.test(c.reason.message)) setError(c.reason.message); }
    if (a.status === 'fulfilled') setAnimales(a.value); else setError(a.reason.message);
    if (s.status === 'fulfilled') setSolicitudes(s.value);
    setCargando(false);
  }, []);

  React.useEffect(() => { recargar(); }, [recargar]);

  const porId = {};
  animales.forEach((a) => { porId[a.id] = a; });

  const pendientes = cuidados
    .filter((c) => c.proxima && !c.completado && diasHasta(c.proxima) <= DIAS_PROXIMOS)
    .sort((x, y) => x.proxima.localeCompare(y.proxima));
  const vencidos = pendientes.filter((c) => diasHasta(c.proxima) < 0).length;

  // Marcar como hecho: la próxima fecha se atendió. Se cierra este pendiente y
  // se abre el formulario para registrar la aplicación (y su siguiente fecha).
  async function marcarHecho(c) {
    setOcupado(c.id); setError('');
    try {
      await window.db.guardarCuidado({ id: c.id, completado: true });
      await recargar();
      setForm({ ...cuidadoVacio(porId[c.animal_id], solicitudes), tipo: c.tipo, descripcion: c.descripcion,
                contacto_nombre: c.contacto_nombre, contacto_telefono: c.contacto_telefono });
    } catch (e) { setError(e.message); }
    finally { setOcupado(''); }
  }

  async function borrar(c) {
    if (!window.confirm('¿Eliminar este registro? No se puede deshacer.')) return;
    try { await window.db.borrarCuidado(c.id); recargar(); } catch (e) { setError(e.message); }
  }

  function descargar() {
    const filas = cuidados.slice().sort((x, y) => ((porId[x.animal_id] || {}).name || '').localeCompare((porId[y.animal_id] || {}).name || '', 'es'));
    window.descargarExcel('Salud de los perritos', filas, [
      { titulo: 'Perrito', valor: (c) => (porId[c.animal_id] || {}).name },
      { titulo: 'Estado del perrito', valor: (c) => (porId[c.animal_id] || {}).status },
      { titulo: 'Tipo', valor: (c) => c.tipo },
      { titulo: 'Detalle', valor: (c) => c.descripcion },
      { titulo: 'Se aplicó', valor: (c) => c.fecha },
      { titulo: 'Próxima fecha', valor: (c) => c.proxima },
      { titulo: 'Próxima atendida', valor: (c) => (c.proxima ? (c.completado ? 'Sí' : 'No') : '') },
      { titulo: 'Contacto', valor: (c) => c.contacto_nombre },
      { titulo: 'WhatsApp', valor: (c) => c.contacto_telefono },
      { titulo: 'Notas', valor: (c) => c.notas },
    ]);
  }

  const historial = perroSel ? cuidados.filter((c) => c.animal_id === perroSel)
    .sort((x, y) => (y.fecha || y.proxima || '').localeCompare(x.fecha || x.proxima || '')) : [];

  const tarjeta = { background: '#fff', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)' };

  function FilaCuidado({ c, conPerro }) {
    const animal = porId[c.animal_id];
    const dias = diasHasta(c.proxima);
    const pendiente = c.proxima && !c.completado;
    const color = !pendiente ? 'var(--text-secondary)' : dias < 0 ? 'var(--status-error)' : dias <= 7 ? 'var(--status-warning)' : 'var(--action-primary)';
    // Si el registro no trae contacto (por ejemplo, se capturó desde la ficha
    // del perrito), se usa la familia de su adopción aprobada.
    const sugerido = contactoSugerido(animal, solicitudes);
    const contacto = c.contacto_telefono
      ? { nombre: c.contacto_nombre, telefono: c.contacto_telefono }
      : sugerido;
    const wa = contacto.telefono
      ? window.enlaceWhatsApp(contacto.telefono, mensajeRecordatorio({ ...c, contacto_nombre: contacto.nombre }, animal))
      : '';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
        {conPerro ? (
          <div style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, background: animal && animal.photo ? `${animal.photo_pos || 'center'}/cover no-repeat url(${animal.photo})` : 'var(--blue-100)' }} />
        ) : null}
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <i data-lucide={ICONO_CUIDADO[c.tipo] || 'clipboard-list'} style={{ width: 16, height: 16, color: 'var(--action-primary)' }} />
            <b style={{ color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}>{conPerro && animal ? `${animal.name} · ` : ''}{c.tipo}{c.descripcion ? ` — ${c.descripcion}` : ''}</b>
          </div>
          <div style={{ font: 'var(--font-caption)', color: 'var(--text-secondary)', marginTop: 3 }}>
            {c.fecha ? `Aplicada: ${window.fechaLegible(c.fecha)}` : 'Sin aplicar todavía'}
            {c.fecha && !c.proxima ? <b style={{ color: 'var(--status-success)' }}> · ✓ no se repite</b> : null}
            {contacto.nombre ? ` · Contacto: ${contacto.nombre}` : ''}
          </div>
        </div>
        {c.proxima ? (
          <div style={{ textAlign: 'right', minWidth: 150 }}>
            <div style={{ font: 'var(--font-body-sm)', fontWeight: 700, color }}>
              {!pendiente ? 'Atendida' : dias < 0 ? `Vencida hace ${-dias} día${dias === -1 ? '' : 's'}` : dias === 0 ? 'Es hoy' : `En ${dias} día${dias === 1 ? '' : 's'}`}
            </div>
            <div style={{ font: 'var(--font-caption)', color: 'var(--text-secondary)' }}>Próxima: {window.fechaLegible(c.proxima)}</div>
          </div>
        ) : null}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {pendiente && wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" title="Abre WhatsApp con el recordatorio ya escrito" style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, background: '#25D366', color: '#08361b', textDecoration: 'none',
              borderRadius: 'var(--radius-button)', padding: '8px 12px', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
            }}>
              <i data-lucide="message-circle" style={{ width: 15, height: 15 }} /> Recordar
            </a>
          ) : null}
          {pendiente ? <Button size="sm" variant="secondary" icon="check" disabled={ocupado === c.id} onClick={() => marcarHecho(c)}>Hecho</Button> : null}
          <Button size="sm" variant="ghost" icon="pencil" onClick={() => setForm({ ...c, fecha: c.fecha || '', proxima: c.proxima || '' })}>Editar</Button>
          <Button size="sm" variant="ghost" icon="trash-2" onClick={() => borrar(c)}>Borrar</Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <span style={{ font: 'var(--font-eyebrow)', color: 'var(--action-primary)', textTransform: 'uppercase' }}>Adopta un Olvidado · Admin</span>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', margin: '8px 0 6px' }}>
        <h1 style={{ font: 'var(--font-h2)', color: 'var(--text-primary)', margin: 0 }}>Salud de los perritos</h1>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon="download" onClick={descargar} disabled={cuidados.length === 0}>Descargar Excel</Button>
          <Button variant="cta" icon="plus" onClick={() => setForm(cuidadoVacio(porId[perroSel], solicitudes))} disabled={faltaTabla}>Registrar cuidado</Button>
        </div>
      </div>
      <p style={{ font: 'var(--font-body-base)', color: 'var(--text-secondary)', margin: '0 0 24px', maxWidth: 720 }}>
        Vacunas, desparasitaciones, esterilizaciones y revisiones. Lo que está vencido o por vencer
        aparece arriba, con un botón para mandar el recordatorio por WhatsApp.
      </p>

      {faltaTabla ? (
        <div style={{ background: 'var(--status-warning-bg)', borderRadius: 'var(--radius-sm)', padding: '14px 18px', marginBottom: 20, font: 'var(--font-body-sm)', color: 'var(--text-primary)' }}>
          Falta crear la tabla de salud. Corre <b>supabase/evolutivos-diciembre.sql</b> en el SQL Editor de Supabase.
        </div>
      ) : null}
      {error ? <div style={{ background: 'var(--status-error-bg)', color: 'var(--status-error)', borderRadius: 'var(--radius-sm)', padding: '14px 18px', marginBottom: 20, font: 'var(--font-body-sm)' }}>{error}</div> : null}

      {cargando ? <p style={{ color: 'var(--text-muted)' }}>Cargando...</p> : (
        <React.Fragment>
          <section style={{ ...tarjeta, marginBottom: 28, overflow: 'hidden' }}>
            <div style={{ padding: '18px 18px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ font: 'var(--font-h4)', color: 'var(--text-primary)', margin: 0 }}>Pendientes</h2>
              {vencidos ? <Badge tone="warning">{vencidos} vencido{vencidos === 1 ? '' : 's'}</Badge> : null}
              <span style={{ font: 'var(--font-caption)', color: 'var(--text-secondary)' }}>Vencidos y los próximos {DIAS_PROXIMOS} días</span>
            </div>
            {pendientes.length === 0 ? (
              <div style={{ padding: '24px 18px 28px', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)' }}>
                Nada pendiente por ahora. 🎉
              </div>
            ) : pendientes.map((c) => <FilaCuidado key={c.id} c={c} conPerro />)}
          </section>

          <section style={{ ...tarjeta, overflow: 'hidden' }}>
            <div style={{ padding: 18, display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap' }}>
              <h2 style={{ font: 'var(--font-h4)', color: 'var(--text-primary)', margin: 0, flex: '1 1 200px' }}>Historial por perrito</h2>
              <select value={perroSel} onChange={(e) => setPerroSel(e.target.value)} aria-label="Elegir perrito"
                style={{ font: 'var(--font-body-base)', fontFamily: 'var(--font-body)', padding: '10px 14px', borderRadius: 'var(--radius-input)', border: '1.5px solid var(--border-default)', background: '#fff', minWidth: 240 }}>
                <option value="">Elige un perrito…</option>
                {animales.slice().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((a) => {
                  const n = cuidados.filter((c) => c.animal_id === a.id).length;
                  return <option key={a.id} value={a.id}>{a.name}{n ? ` (${n})` : ''}</option>;
                })}
              </select>
            </div>
            {!perroSel ? null : historial.length === 0 ? (
              <div style={{ padding: '20px 18px 26px', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)' }}>
                Todavía no hay registros de {(porId[perroSel] || {}).name}. Usa «Registrar cuidado».
              </div>
            ) : historial.map((c) => <FilaCuidado key={c.id} c={c} />)}
          </section>
        </React.Fragment>
      )}

      <CuidadoFormModal form={form} setForm={setForm} animales={animales} solicitudes={solicitudes}
        onClose={() => setForm(null)} onGuardado={() => { setForm(null); recargar(); }} />
    </div>
  );
}

// =============================================================================
// «Vacunas y salud» dentro de la ficha del perrito (agregar y editar).
//
// Pedido de las fundadoras: registrar las fechas en el mismo lugar donde dan
// de alta al perrito, sin ir a otra pestaña.
//
//   - Perrito que ya existe (tiene id): cada registro se guarda al momento.
//   - Perrito nuevo: los registros se quedan en «pendientes» y AdminApp los
//     guarda en cuanto el perrito se guarda y ya tiene id.
// =============================================================================

function registroVacio() {
  return { tipo: 'Vacuna', descripcion: '', fecha: hoyISO(), proxima: '' };
}

function SaludDelAnimal({ animalId, pendientes, setPendientes }) {
  const [registros, setRegistros] = React.useState([]);
  const [nuevo, setNuevo] = React.useState(registroVacio());
  const [abierto, setAbierto] = React.useState(false);
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState('');

  const cargar = React.useCallback(() => {
    if (!animalId) { setRegistros([]); return; }
    window.db.listCuidados()
      .then((todos) => setRegistros(todos.filter((c) => c.animal_id === animalId)))
      .catch((e) => setError(/health_records/.test(e.message) ? 'Falta crear la tabla de salud: corre supabase/evolutivos-diciembre.sql en Supabase.' : e.message));
  }, [animalId]);

  React.useEffect(() => { cargar(); }, [cargar]);
  React.useEffect(() => { window.lucide && window.lucide.createIcons(); });

  const lista = (animalId ? registros : pendientes)
    .slice().sort((x, y) => (y.fecha || y.proxima || '').localeCompare(x.fecha || x.proxima || ''));
  const set = (c, v) => setNuevo((n) => ({ ...n, [c]: v }));

  async function agregar() {
    if (!nuevo.fecha && !nuevo.proxima) { setError('Pon la fecha en que se aplicó, la próxima, o las dos.'); return; }
    setError('');
    const registro = esUnicaVez(nuevo.tipo, nuevo.fecha) ? { ...nuevo, proxima: '' } : nuevo;
    if (!animalId) {
      setPendientes((p) => p.concat({ ...registro, _tmp: String(Date.now()) }));
    } else {
      setGuardando(true);
      try { await window.db.guardarCuidado({ ...registro, animal_id: animalId }); cargar(); }
      catch (e) { setError(/health_records/.test(e.message) ? 'Falta crear la tabla de salud: corre supabase/evolutivos-diciembre.sql en Supabase.' : e.message); return; }
      finally { setGuardando(false); }
    }
    setNuevo({ ...registroVacio(), tipo: nuevo.tipo });
    setAbierto(false);
  }

  async function quitar(r) {
    if (!animalId) { setPendientes((p) => p.filter((x) => x._tmp !== r._tmp)); return; }
    if (!window.confirm('¿Borrar este registro?')) return;
    try { await window.db.borrarCuidado(r.id); cargar(); } catch (e) { setError(e.message); }
  }

  const estiloCampo = { font: 'var(--font-body-sm)', fontFamily: 'var(--font-body)', padding: '9px 10px', borderRadius: 'var(--radius-input)', border: '1.5px solid var(--border-default)', background: '#fff', color: 'var(--text-primary)', width: '100%', minWidth: 0, boxSizing: 'border-box' };
  const etiqueta = { fontSize: 'var(--text-2xs)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4, display: 'block' };
  const atajo = (texto, dias) => (
    <button type="button" key={texto} onClick={() => set('proxima', sumarDias(nuevo.fecha || hoyISO(), dias))} style={{
      border: '1px solid var(--border-default)', background: '#fff', borderRadius: 999, padding: '3px 9px',
      fontSize: 'var(--text-2xs)', fontWeight: 600, color: 'var(--action-primary)', cursor: 'pointer', fontFamily: 'var(--font-body)',
    }}>{texto}</button>
  );

  return (
    <div id="salud-del-animal" style={{ background: 'var(--surface-alt)', borderRadius: 'var(--radius-sm)', padding: 16, scrollMarginTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <i data-lucide="syringe" style={{ width: 18, height: 18, color: 'var(--action-primary)' }} />
        <span style={{ font: 'var(--font-body-sm)', fontWeight: 700, color: 'var(--text-primary)' }}>Vacunas y salud</span>
      </div>
      <p style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
        Vacunas, desparasitaciones, esterilización y revisiones, con su fecha y la próxima.
        {!animalId ? ' Se guardan junto con el perrito.' : ''}
      </p>

      {lista.length === 0 ? (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', margin: '0 0 12px' }}>Sin registros todavía.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {lista.map((r) => {
            const dias = r.proxima && !r.completado ? diasHasta(r.proxima) : null;
            return (
              <div key={r.id || r._tmp} style={{ background: '#fff', borderRadius: 8, padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <i data-lucide={ICONO_CUIDADO[r.tipo] || 'clipboard-list'} style={{ width: 15, height: 15, color: 'var(--action-primary)', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {r.tipo}{r.descripcion ? ` — ${r.descripcion}` : ''}
                  </div>
                  <div style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)' }}>
                    {lineaEstado(r)}
                    {r.fecha && !r.proxima ? <b style={{ color: 'var(--status-success)' }}> · ✓ no se repite</b> : null}
                    {dias !== null && dias < 0 ? <b style={{ color: 'var(--status-error)' }}> · vencida</b> : null}
                  </div>
                </div>
                <button type="button" onClick={() => quitar(r)} aria-label="Borrar registro" title="Borrar"
                  style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4, display: 'flex' }}>
                  <i data-lucide="x" style={{ width: 16, height: 16 }} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {!abierto ? (
        <button type="button" onClick={() => setAbierto(true)} style={{
          border: '1.5px dashed var(--border-strong)', background: 'transparent', borderRadius: 8, padding: '9px 12px', width: '100%',
          fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--action-primary)', cursor: 'pointer',
        }}>+ Agregar vacuna, desparasitación…</button>
      ) : (
        <div style={{ background: '#fff', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label><span style={etiqueta}>Tipo</span>
            <select value={nuevo.tipo} onChange={(e) => set('tipo', e.target.value)} style={estiloCampo}>
              {TIPOS_CUIDADO.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label><span style={etiqueta}>Detalle (opcional)</span>
            <input value={nuevo.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder={EJEMPLO_DETALLE[nuevo.tipo]} style={estiloCampo} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: esUnicaVez(nuevo.tipo, nuevo.fecha) ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
            <label><span style={etiqueta}>Se aplicó el</span>
              <input type="date" value={nuevo.fecha} onChange={(e) => set('fecha', e.target.value)} style={estiloCampo} />
            </label>
            {esUnicaVez(nuevo.tipo, nuevo.fecha) ? null : (
              <label><span style={etiqueta}>Próxima fecha <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>(opcional)</span></span>
                <input type="date" value={nuevo.proxima} onChange={(e) => set('proxima', e.target.value)} style={estiloCampo} />
              </label>
            )}
          </div>
          {esUnicaVez(nuevo.tipo, nuevo.fecha) ? (
            <span style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)' }}>La esterilización se hace una sola vez: no lleva próxima fecha.</span>
          ) : (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 'var(--text-2xs)', color: 'var(--text-secondary)' }}>Próxima:</span>
              <button type="button" onClick={() => set('proxima', '')} style={{
                border: `1px solid ${nuevo.proxima ? 'var(--border-default)' : 'var(--action-primary)'}`, background: nuevo.proxima ? '#fff' : 'var(--surface-brand-soft)',
                borderRadius: 999, padding: '3px 9px', fontSize: 'var(--text-2xs)', fontWeight: 600, color: 'var(--action-primary)', cursor: 'pointer', fontFamily: 'var(--font-body)',
              }}>No se repite</button>
              {atajo('3 sem', 21)}{atajo('1 mes', 30)}{atajo('3 meses', 91)}{atajo('6 meses', 182)}{atajo('1 año', 365)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={agregar} disabled={guardando} style={{
              flex: 1, border: 'none', background: 'var(--action-primary)', color: '#fff', borderRadius: 'var(--radius-button)', padding: '9px 12px',
              fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer',
            }}>{guardando ? 'Guardando…' : 'Agregar'}</button>
            <button type="button" onClick={() => { setAbierto(false); setError(''); }} style={{
              border: 'none', background: 'transparent', color: 'var(--text-secondary)', padding: '9px 12px', cursor: 'pointer',
              fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
            }}>Cancelar</button>
          </div>
        </div>
      )}
      {error ? <div style={{ marginTop: 10, fontSize: 'var(--text-sm)', color: 'var(--status-error)' }}>{error}</div> : null}
    </div>
  );
}

// Lo más urgente de un perrito: el pendiente vencido o más próximo dentro de
// los próximos DIAS_PROXIMOS días. Lo usa la lista de Animales para mostrar el
// aviso y el botón de recordatorio en la fila.
function pendienteMasUrgente(animalId, cuidados) {
  return (cuidados || [])
    .filter((c) => c.animal_id === animalId && c.proxima && !c.completado && diasHasta(c.proxima) <= DIAS_PROXIMOS)
    .sort((x, y) => x.proxima.localeCompare(y.proxima))[0] || null;
}

window.SeccionSalud = SeccionSalud;
window.SaludDelAnimal = SaludDelAnimal;
window.saludHelpers = { diasHasta, contactoSugerido, mensajeRecordatorio, pendienteMasUrgente, DIAS_PROXIMOS };
