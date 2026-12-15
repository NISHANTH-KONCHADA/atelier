export const MASTER_ID = 'master'
export const KNOWLEDGE_ID = 'knowledge'

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length
