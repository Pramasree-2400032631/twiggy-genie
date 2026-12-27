
import {
  Client
} from "@modelcontextprotocol/sdk/client/index.js";

import {
  StreamableHTTPClientTransport
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function connectMcpClient(token: string) {
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0"
  });

  const transport = new StreamableHTTPClientTransport(
    new URL("http://localhost:3001/mcp"),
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
