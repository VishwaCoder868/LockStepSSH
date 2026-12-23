/** Makes any text safe as ONE word in a shell command, for example a file name with spaces. */
export function quote(text: string): string {
  if (text.includes('\0')) throw new Error('A command cannot contain a zero byte')
  return `'${text.replaceAll("'", `'\\''`)}'`
}
