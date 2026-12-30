/** Navegador aberto dentro de outro aplicativo (Google no iPhone, LinkedIn, Instagram) costuma ignorar downloads. */
const EMBEDDED = /GSA\/|LinkedInApp|Instagram|FBAN|FBAV|; wv\)/;

/** Entrega um arquivo montado no navegador. Nada passa por servidor. */
export async function download(name: string, content: string, type: string): Promise<void> {
  const file = new File([content], name, { type });
  if (EMBEDDED.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Fechar a janela de compartilhar é uma escolha, e não uma falha.
      if ((error as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  // O Safari ainda está lendo o endereço quando o clique volta.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
