
const express = require("express");
const router = express.Router();

const authMiddleware = require("./middleware/authMiddleware");
const createMcpServer = require("./mcp/mcpServer");

const {
  StreamableHTTPServerTransport
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");

router.post("/", authMiddleware, async (req, res) => {
  let transport;
  let server;

  try {
    console.log("MCP STEP 1: Request received");

    const userId = req.user.userId;

    console.log("MCP STEP 2: User authenticated");

    server = createMcpServer(userId);

    console.log("MCP STEP 3: MCP server created");

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    console.log("MCP STEP 4: Transport created");

    await server.connect(transport);

    console.log("MCP STEP 5: Server connected");

    await transport.handleRequest(req, res, req.body);

    console.log("MCP STEP 6: Request handled");

  } catch (error) {
    console.error("MCP ERROR MESSAGE:", error.message);
    console.error("MCP ERROR STACK:", error.stack);

    if (!res.headersSent) {
      res.status(500).json({
        message: "MCP server error",
        error: error.message
      });
    }
  }
});

module.exports = router;
