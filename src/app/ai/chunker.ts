/** Splits text into overlapping chunks on paragraph/sentence boundaries for embedding. */
export const chunkText = (text: string, maxChars = 1200, overlap = 150): string[] => {
    const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
    if (!clean) return []
    if (clean.length <= maxChars) return [clean]

    const pieces = clean
        .split(/\n\n+/)
        .flatMap((p) => (p.length > maxChars ? (p.match(/[^.!?\n]+[.!?]*\s*/g) ?? [p]) : [p]))
        .map((p) => p.trim())
        .filter(Boolean)

    const chunks: string[] = []
    let current = ''
    for (const piece of pieces) {
        if (piece.length > maxChars) {
            // Hard split an oversized sentence.
            if (current) chunks.push(current)
            current = ''
            for (let i = 0; i < piece.length; i += maxChars - overlap) chunks.push(piece.slice(i, i + maxChars))
            continue
        }
        if ((current + '\n\n' + piece).length > maxChars && current) {
            chunks.push(current)
            current = current.slice(-overlap) + '\n\n' + piece
        } else {
            current = current ? current + '\n\n' + piece : piece
        }
    }
    if (current) chunks.push(current)
    return chunks
}
