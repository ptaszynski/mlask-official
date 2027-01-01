/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.0: reads the data files.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// Node.js reads a file of the computer with its own function, because fetch works only with addresses of the web there.
// Build tools for web pages must not look for this function: the comment in the import stops webpack, and the field
// "browser" in package.json stops the other tools.
async function open(address) {
  if (!String(address).startsWith('file:')) return fetch(address);
  const { readFile } = await import(/* webpackIgnore: true */ 'node:fs/promises');
  return new Response(await readFile(new URL(address)));
}

// Returns the content of a file. report(bytes) gets the size of every part that arrives. A file packed with gzip is
// unpacked here, because not every web server tells the browser to do it.
export async function read(address, report) {
  const answer = await open(address);
  // Some web servers send a page in place of a missing file.
  if (!answer.ok || /html/.test(answer.headers.get('content-type'))) throw new Error(`The data file was not found: ${address}`);
  const parts = [], reader = answer.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    parts.push(part.value);
    report(part.value.length);
  }
  const file = new Blob(parts);
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const packed = first === 0x1f && second === 0x8b;
  return new Response(packed ? file.stream().pipeThrough(new DecompressionStream('gzip')) : file).arrayBuffer();
}
