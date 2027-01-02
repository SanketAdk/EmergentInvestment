/**
 * A page may save its drawing state and never restore it, or restore it too
 * often. What is drawn after that would land in the wrong place. This counts
 * both in the commands of a page, so that they can be evened out first.
 */
export function openStates(commands: string): { missing: number; open: number } {
  const separator = /[\s<>[\]{}()%/]/;
  let depth = 0;
  let least = 0;
  let at = 0;
  while (at < commands.length) {
    const character = commands.charAt(at);
    if (character === "%") {
      while (at < commands.length && !"\r\n".includes(commands.charAt(at))) at++;
    } else if (character === "(") {
      at = afterText(commands, at);
    } else if (character === "<" && commands.charAt(at + 1) !== "<") {
      const end = commands.indexOf(">", at);
      if (end < 0) break;
      at = end + 1;
    } else if (/[\s<>[\]{})]/.test(character)) {
      at++;
    } else {
      let end = at + 1;
      while (end < commands.length && !separator.test(commands.charAt(end))) end++;
      const word = commands.slice(at, end);
      at = end;
      if (word === "q") depth++;
      else if (word === "Q") least = Math.min(least, --depth);
      else if (word === "ID") {
        // The bytes of a small picture inside the page are not commands.
        const picture = /\sEI(?=\s|$)/g;
        picture.lastIndex = at;
        if (!picture.exec(commands)) break;
        at = picture.lastIndex;
      }
    }
  }
  return { missing: Math.abs(least), open: depth - least };
}

function afterText(commands: string, start: number): number {
  let level = 0;
  let at = start;
  do {
    const character = commands.charAt(at);
    if (character === "\\") at++;
    else if (character === "(") level++;
    else if (character === ")") level--;
    at++;
  } while (level > 0 && at < commands.length);
  return at;
}
