/** Entrega um arquivo montado no navegador. Nada passa por servidor. */
export function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  // O Safari ainda está lendo o endereço quando o clique volta.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
