export const mcpConfig = (token: string): string =>
  JSON.stringify(
    { mcpServers: { atelier: { url: `${window.location.origin}/mcp`, transport: 'http', headers: { Authorization: `Bearer ${token}` } } } },
    null,
    2,
  )
