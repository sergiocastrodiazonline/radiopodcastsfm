// Las plantillas son estáticas y pertenecen al proyecto. El motor de reproducción
// actualiza su contenido dinámico; Preact conserva el montaje y el ciclo de vida.
export default function TemplateRegion({ template, name }) {
  return (
    <div
      class={`preact-region preact-region-${name}`}
      dangerouslySetInnerHTML={{ __html: template }}
    />
  );
}
