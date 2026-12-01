import clipboardy from 'clipboardy';

export async function readClipboard() {
  return clipboardy.read();
}

export async function writeClipboard(text) {
  await clipboardy.write(text);
}
