#!/usr/bin/env node
// MCP 서버 entry — stdio JSON-RPC, @modelcontextprotocol/sdk 기반
// 도구 3개: water_guide / water_search / water_query

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { TOOLS } from './tools.mjs';

const server = new Server(
  {
    name: 'water-api-mcp',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// tools/list
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS.map(t => t.schema),
}));

// tools/call
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;
  const tool = TOOLS.find(t => t.schema.name === name);
  if (!tool) {
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: 'unknown_tool', name }) }],
      isError: true,
    };
  }
  try {
    return await tool.handler(args || {});
  } catch (e) {
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: 'handler_exception', message: e.message, stack: e.stack }, null, 2) }],
      isError: true,
    };
  }
});

// stdio transport — Claude Desktop이 stdin/stdout 으로 통신
const transport = new StdioServerTransport();
await server.connect(transport);

// stderr 로만 로그 출력 (stdout 은 MCP 프로토콜 전용)
console.error('water-api-mcp v0.1.0 started (stdio)');
