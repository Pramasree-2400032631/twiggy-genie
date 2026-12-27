
import { connectMcpClient } from "./mcpClient";

async function testMcpClient() {
  try {
    console.log("Connecting to Twiggy Genie MCP server...");

    const token = process.env.TEST_TOKEN;

    if (!token) {
      throw new Error("TEST_TOKEN is missing.");
    }

    const { client, transport } = await connectMcpClient(token);

    console.log("\nMCP connection successful!");

    const result = await client.listTools();

    console.log("\nAvailable MCP tools:");

    for (const tool of result.tools) {
      console.log("-", tool.name);
    }

    await client.close();

  } catch (error) {
    console.error("MCP connection failed:");
    console.error(error);
    process.exitCode = 1;
  }
}

testMcpClient();
