// Decides what a crash report may contain: what went wrong, where in the code,
// and the kind of phone. Everything else is dropped, including anything a later
// version of the reporting library might add.

const pick = (object, keys) => Object.fromEntries(
  keys.filter(key => object?.[key] !== undefined).map(key => [key, object[key]])
);

// Error messages can repeat what was typed or saved. Quoted text can hold more
// quotes, so everything from the first one on is cut off, and so are numbers
// and any non-English text.
export const scrubMessage = (message) => String(message ?? '')
  .replace(/["'`][\s\S]*/, '…')
  .replace(/[^\x20-\x7e…]+/g, '…')
  .replace(/\d+/g, '#')
  .slice(0, 200);

const scrubException = (exception) => ({
  type: exception.type,
  value: scrubMessage(exception.value),
  mechanism: pick(exception.mechanism, ['type', 'handled']),
  ...(exception.stacktrace ? {
    stacktrace: {
      frames: (exception.stacktrace.frames || []).map(frame =>
        pick(frame, ['filename', 'function', 'lineno', 'colno', 'in_app'])),
    },
  } : {}),
});

export const scrubReport = (event) => ({
  ...pick(event, ['event_id', 'timestamp', 'platform', 'level', 'release', 'dist', 'environment', 'debug_meta']),
  exception: { values: (event.exception?.values || []).map(scrubException) },
  contexts: {
    device: pick(event.contexts?.device, ['model', 'family']),
    os:     pick(event.contexts?.os, ['name', 'version']),
    app:    pick(event.contexts?.app, ['app_version', 'app_build']),
  },
  tags: pick(event.tags, ['where']),
});
