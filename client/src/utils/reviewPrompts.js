const SECRET_PATTERN = /(github_pat_[A-Za-z0-9_]+|ghp_[A-Za-z0-9]+|AIza[A-Za-z0-9_-]+|Bearer\s+[A-Za-z0-9._~+\/-]+=*)/gi;

const unique = (items) => [...new Set(items.filter(Boolean))];
const list = (items, empty = 'Ninguno identificado.') => (items.length
  ? items.map((item) => `- ${item}`).join('\n')
  : `- ${empty}`);

function section(prompt, title) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = String(prompt || '').match(new RegExp(`## ${escaped}\\s*\\n+([\\s\\S]*?)(?=\\n## |$)`, 'i'));
  if (!match) return [];
  return match[1].split('\n').map((line) => line.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
}

export function buildSelectedReviewPrompt(repository, findings) {
  if (!findings.length) return '';
  const existingFiles = unique(findings.flatMap((finding) => finding.implementation.existingFiles
    || finding.implementation.files.filter(({ status }) => status === 'existing').map(({ path }) => path)));
  const proposedFiles = unique(findings.flatMap((finding) => finding.implementation.proposedFiles
    || finding.implementation.files.filter(({ status }) => status === 'proposed').map(({ path }) => path)));
  const objectives = findings.map(({ priority, title, recommendation }) => `${priority} · ${title}: ${recommendation}`);
  const evidence = findings.map(({ title, evidence: itemEvidence }) => `${title}: ${itemEvidence}`);
  const steps = findings.flatMap(({ title, implementation }) => implementation.steps.map((step) => `${title}: ${step}`));
  const criteria = unique(findings.flatMap(({ generatedPrompt }) => section(generatedPrompt, 'Criterios de aceptación')));
  const tests = unique(findings.flatMap(({ generatedPrompt }) => section(generatedPrompt, 'Pruebas y validación')));
  const prompt = [
    '# Implementación de mejoras seleccionadas',
    `## Repositorio\n\n${repository}`,
    `## Objetivo\n\n${list(objectives)}`,
    '## Contexto confirmado\n\n- Las mejoras proceden de hallazgos revisados sobre el contexto técnico seleccionado por RepoPilot.\n- Verifica cualquier información que no esté respaldada por los archivos existentes indicados.',
    `## Evidencia del problema\n\n${list(evidence)}`,
    `## Archivos existentes\n\n${list(existingFiles)}`,
    `## Archivos propuestos\n\n${list(proposedFiles)}`,
    `## Pasos de implementación\n\n${list(steps)}`,
    '## Restricciones\n\n- No expongas secretos ni credenciales.\n- No inventes dependencias, rutas ni comportamientos no confirmados.\n- Implementa únicamente las mejoras seleccionadas.\n- Conserva la funcionalidad existente y evita refactors ajenos al objetivo.',
    `## Criterios de aceptación\n\n${list(criteria, 'Concreta criterios verificables para cada hallazgo antes de implementar.')}`,
    `## Pruebas y validación\n\n${list(tests, 'Define una validación específica para cada comportamiento modificado y ejecuta la suite disponible.')}`,
  ].join('\n\n');
  return prompt.replace(SECRET_PATTERN, '[REDACTADO]').slice(0, 20_000);
}
