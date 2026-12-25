// Vite resuelve estos archivos durante la compilación y devuelve sus URL finales con hash.
const modules = import.meta.glob('../../assets/*.parquet', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function bundledParquetDatasets() {
  return Object.entries(modules).map(([path, url]) => {
    const encodedName = path.split('/').pop() || '';
    let name = encodedName;
    try { name = decodeURIComponent(encodedName); } catch {}
    return { id: `asset:${name}`, kind: 'url', fname: name, url, size: 0 };
  }).sort((a, b) => a.fname.localeCompare(b.fname, 'es'));
}
