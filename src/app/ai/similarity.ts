export const cosineSimilarity = (a: number[], b: number[]): number => {
    const len = Math.min(a.length, b.length)
    let dot = 0
    let na = 0
    let nb = 0
    for (let i = 0; i < len; i++) {
        dot += a[i] * b[i]
        na += a[i] * a[i]
        nb += b[i] * b[i]
    }
    return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb))
}

export const topK = <T extends { embedding: number[] }>(query: number[], items: T[], k: number) =>
    items
        .map((item) => ({ item, score: cosineSimilarity(query, item.embedding) }))
        .sort((x, y) => y.score - x.score)
        .slice(0, k)
