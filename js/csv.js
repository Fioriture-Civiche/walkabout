// Scarico dei contributi in CSV (apribile con Excel o Fogli Google).

export function scaricaCsv(walkId, contributi) {
  const colonne = ['createdAt', 'stopName', 'feel', 'change', 'prompt', 'mediaType', 'text', 'lat', 'lng', 'acc', 'deviceId', 'id'];
  const cella = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const righe = contributi.map((e) => colonne.map((c) => cella(c === 'createdAt' ? new Date(e.createdAt).toISOString() : e[c])).join(','));
  const blob = new Blob(['\ufeff' + [colonne.join(','), ...righe].join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `walkabout-${walkId}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
