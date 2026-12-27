
import {
  Client
} from "@modelcontextprotocol/sdk/client/index.js";

import {
  StreamableHTTPClientTransport
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const MCP_URL =
  process.env.MCP_URL || "http://localhost:3001/mcp";

export async function connectMcpClient(token: string) {
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0"
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(MCP_URL),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    }
  );

  await client.connect(transport);

  return { client, transport };
}
