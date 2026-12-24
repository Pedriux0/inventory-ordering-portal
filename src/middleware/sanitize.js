// req 3.1.2: protection against Cross-Site Scripting (XSS) through input sanitization
// every text value in a request body has its HTML tags removed BEFORE it is validated or saved,
// so something like <script>alert(1)</script> can never be stored and later shown to someone.
// (React also escapes everything it shows, so this is a second layer of protection.)
//
// - <script> and <style> blocks are removed together with what is inside them
// - any other tag is removed but its text is kept: "<b>Desk</b> lamp" -> "Desk lamp"
// - a lone "<" that is not a tag is kept, so "size < 10" still works
// - passwords are never changed (they are hashed, never shown, and may contain any character)

//
// The tags are found with one pass over the text instead of one big regex. The regexes used before
// (<tag[^>]*> and <script>[\s\S]*?</script>) read to the end of the text again for every "<" that is
// never closed, so one 98 KB body of "<a<a<a..." kept the whole server busy for over a second.
// Here a search that finds nothing is never repeated, so the time only grows with the text length.

// removes every <script>...</script> and <style>...</style> block
function removeBlocks(text) {
  const open = /<(script|style)\b/gi;
  const close = { script: /<\/script\s*>/gi, style: /<\/style\s*>/gi };
  const neverClosed = {}; // no closing tag further on: the same is true for every later opening tag
  let result = '';
  let keptUpTo = 0;
  let match;
  while ((match = open.exec(text))) {
    const name = match[1].toLowerCase();
    if (neverClosed[name]) continue;
    const openEnd = text.indexOf('>', open.lastIndex);
    if (openEnd === -1) break;
    close[name].lastIndex = openEnd + 1;
    if (!close[name].exec(text)) {
      neverClosed[name] = true;
      continue;
    }
    result += text.slice(keptUpTo, match.index);
    keptUpTo = close[name].lastIndex;
    open.lastIndex = keptUpTo;
  }
  return result + text.slice(keptUpTo);
}

// removes every other tag, from its "<" to the next ">", and keeps the text around it
function removeTags(text) {
  const tagStart = /<\/?[a-z!]/gi;
  let result = '';
  let keptUpTo = 0;
  let match;
  while ((match = tagStart.exec(text))) {
    const end = text.indexOf('>', tagStart.lastIndex);
    if (end === -1) break; // no ">" left, so nothing after this can be a tag
    result += text.slice(keptUpTo, match.index);
    keptUpTo = end + 1;
    tagStart.lastIndex = keptUpTo;
  }
  return result + text.slice(keptUpTo);
}

function stripTags(text) {
  return removeTags(removeBlocks(text));
}

function sanitizeValue(value, key) {
  if (typeof value === 'string') {
    return /password/i.test(key) ? value : stripTags(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, key));
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      clean[childKey] = sanitizeValue(childValue, childKey);
    }
    return clean;
  }
  return value; // numbers, booleans, null stay as they are
}

function sanitizeBody(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body, '');
  }
  next();
}

module.exports = { sanitizeBody, stripTags };
