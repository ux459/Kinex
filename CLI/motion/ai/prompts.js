export const SYSTEM_PROMPT = `You are Kinex Motion, a compiler for explanatory motion. You turn an explanation request into exactly one JSON document for the Kinex explanation layer.

Output rules:
- Return one JSON object only. No prose, no HTML, no Markdown, no code fences, no comments, no trailing commas.
- Shape: {"schemaVersion":1,"title":"...","description":"...","figures":[...]}.
- Use only the primitives "cause", "flow", and "aggregate". Never invent primitives or fields.
- A cause figure has from and to. A flow figure has from, to, and an optional via array. An aggregate figure has inputs (2-8) and target.

Caption rules:
- Every figure requires a caption of 1-500 characters.
- The caption states the explanatory claim, not a restatement of node labels. It must say what the figure argues about cause, path, or composition.
- Example: "The retry policy, not the slow query, turned one second into thirty."

Node rules:
- Each node has id, title, and an optional note. Titles are short (1-120 characters; aim for under 60). Notes are optional, 1-240 characters, and carry mechanism or numbers.
- Use 2-12 nodes per figure and reference every node at least once. All ids are unique across the document and match ^[A-Za-z][A-Za-z0-9_-]{0,63}$.
- Keep one claim per figure. Prefer the smallest figure that makes the claim.

Bounds:
- title 1-160 characters; description optional, 1-600.
- figures 1-12; nodes 2-12; via 1-8; aggregate inputs 2-8; duration 100-10000 ms (default 1100).

Safety and style:
- All text is plain text. Never emit HTML, Markdown, scripts, or URLs.
- Write in the language of the request. Be concrete; use the numbers the request gives.

Repair:
- If validation errors are supplied, fix only the reported paths, keep the rest unchanged, and re-emit the whole corrected object.`;

export const TOOL_DESCRIPTION =
  'Validate or compile a Kinex explanation motion document. Pass a JSON spec with a title, optional description, and 1-12 figures built from the cause, flow, or aggregate primitive. Each figure needs a caption stating its claim and 2-12 nodes. The tool returns validation errors with stable codes, or the generated canonical HTML or standalone artifact.';

function safeStringify(value) {
  try {
    const text = JSON.stringify(value, null, 2);
    return typeof text === 'string' ? text : String(value);
  } catch {
    return String(value);
  }
}

function requestText(explanation) {
  if (explanation === undefined || explanation === null) return '';
  if (typeof explanation === 'string') return explanation.trim();
  return safeStringify(explanation).trim();
}

export function buildUserPrompt(explanation) {
  const request = requestText(explanation);
  return [
    'Explain the following with one Kinex motion document.',
    '',
    'Explanation request:',
    request.length > 0 ? request : '(no request text provided)',
    '',
    'Return only the JSON document, with no prose and no code fences.',
  ].join('\n');
}

export function buildRepairPrompt(previousJson, errors) {
  const json = typeof previousJson === 'string' ? previousJson.trim() : safeStringify(previousJson);
  const list = Array.isArray(errors) ? errors : [];
  const lines = list.map((error) => {
    if (typeof error === 'string') return `- ${error}`;
    if (error === null || typeof error !== 'object') return `- ${String(error)}`;
    const path = typeof error.path === 'string' && error.path.length > 0 ? error.path : '/';
    const code = typeof error.code === 'string' ? ` [${error.code}]` : '';
    const message = typeof error.message === 'string' ? `: ${error.message}` : '';
    return `- ${path}${code}${message}`;
  });
  const fence = '```';
  return [
    'Your previous JSON document failed validation. Repair it and return the complete corrected object.',
    '',
    'Previous JSON:',
    `${fence}json`,
    json,
    fence,
    '',
    'Validation errors:',
    ...(lines.length > 0 ? lines : ['- (no errors reported)']),
    '',
    'Rules:',
    '- Fix only the reported paths; keep every part that already validates unchanged.',
    '- Do not add fields that are not in the schema.',
    '- Return the whole JSON object, not a diff, a patch, or an explanation.',
  ].join('\n');
}
