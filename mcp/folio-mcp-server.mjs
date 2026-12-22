#!/usr/bin/env node
/**
 * Folio Local MCP Server (stdio, JSON-RPC 2.0)
 * Connects to a self-hosted Folio instance using a Bearer API key.
 *
 * Required env:
 *   FOLIO_API_KEY   - API key created in Folio -> Settings -> API & n8n (folio_...)
 * Optional env:
 *   FOLIO_URL       - Base URL (default: https://folio.129.80.143.125.sslip.io)
 */

import readline from "node:readline";

const FOLIO_URL = (
  process.env.FOLIO_URL || "https://folio.129.80.143.125.sslip.io"
).replace(/\/$/, "");
const FOLIO_API_KEY = (process.env.FOLIO_API_KEY || "").trim();

const SERVER_INFO = {
  name: "folio-mcp",
  version: "1.0.0",
};

const PROTOCOL_VERSION = "2024-11-05";

const TOOLS = [
  {
    name: "list_workspaces",
    description: "List all workspaces in Folio.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "list_folders",
    description:
      "List all folders (including nested parentId hierarchy) in a workspace.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: {
          type: "string",
          description: "Optional workspace ID (defaults to primary workspace).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_folder",
    description:
      "Create a new folder or nested subfolder inside a workspace.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Folder name." },
        parentId: {
          type: ["string", "null"],
          description: "Parent folder ID for nesting, or null for root.",
        },
        workspaceId: { type: "string", description: "Optional workspace ID." },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "update_folder",
    description:
      "Rename a folder, move it under another parentId (or null for root), or change sortOrder.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Folder ID." },
        name: { type: "string", description: "New folder name." },
        parentId: {
          type: ["string", "null"],
          description: "New parent folder ID, or null to move to root.",
        },
        sortOrder: { type: "number", description: "Optional sort order." },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_folder",
    description:
      "Delete a folder (child folders are re-parented, documents are moved to root).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Folder ID to delete." },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_documents",
    description:
      "List documents with metadata (id, title, folderId, tags, favorite, updatedAt) without full HTML body.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: { type: "string" },
        filter: {
          type: "string",
          enum: ["all", "unread", "recent", "favorites", "archive", "trash"],
          description: "View filter (default: all).",
        },
        folderId: {
          type: "string",
          description: "Filter documents inside a specific folder.",
        },
        tagId: {
          type: "string",
          description: "Filter documents with a specific tag.",
        },
        sort: {
          type: "string",
          enum: ["updatedAt", "createdAt", "title", "byteSize"],
        },
        order: { type: "string", enum: ["asc", "desc"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_document",
    description:
      "Get details for a single document. Set includeHtml=true to retrieve the raw HTML source.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Document ID." },
        includeHtml: {
          type: "boolean",
          description: "Include raw HTML content (default: false).",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "search_documents",
    description:
      "Full-text search across document titles and HTML text content using SQLite FTS5.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query." },
        workspaceId: { type: "string" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "create_document",
    description:
      "Create a new raw HTML document in Folio. Preserves HTML verbatim and auto-extracts <title> if omitted.",
    inputSchema: {
      type: "object",
      properties: {
        htmlContent: { type: "string", description: "Raw HTML source." },
        title: { type: "string", description: "Optional title override." },
        folderId: { type: ["string", "null"] },
        tagNames: {
          type: "array",
          items: { type: "string" },
          description: "Tag names (auto-created if missing).",
        },
        allowExternalNetwork: {
          type: "boolean",
          description: "Allow external HTTPS CDN resources (Tailwind/Chart.js/Fonts).",
        },
        workspaceId: { type: "string" },
      },
      required: ["htmlContent"],
      additionalProperties: false,
    },
  },
  {
    name: "update_document",
    description:
      "Update a document's title, folderId, tags, favorite/archive status, external network setting, or HTML content.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Document ID." },
        title: { type: "string" },
        folderId: {
          type: ["string", "null"],
          description: "Destination folder ID or null for root.",
        },
        tagIds: {
          type: "array",
          items: { type: "string" },
          description: "Complete list of tag IDs to assign.",
        },
        isFavorite: { type: "boolean" },
        isArchived: { type: "boolean" },
        isRead: { type: "boolean" },
        allowExternalNetwork: { type: "boolean" },
        htmlContent: { type: "string" },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "bulk_organize_documents",
    description:
      "Perform bulk actions on multiple documents at once: move to folder, addTag, removeTag, favorite, archive, trash, restore.",
    inputSchema: {
      type: "object",
      properties: {
        documentIds: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
        },
        action: {
          type: "string",
          enum: [
            "move",
            "addTag",
            "removeTag",
            "favorite",
            "unfavorite",
            "markRead",
            "markUnread",
            "archive",
            "unarchive",
            "trash",
            "restore",
          ],
        },
        folderId: {
          type: ["string", "null"],
          description: "Required when action='move'.",
        },
        tagId: {
          type: "string",
          description: "Required when action='addTag' or 'removeTag'.",
        },
      },
      required: ["documentIds", "action"],
      additionalProperties: false,
    },
  },
  {
    name: "list_tags",
    description: "List all tags in a workspace.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_tag",
    description: "Create a tag (or return existing tag with same name).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Tag name." },
        color: {
          type: "string",
          description: "Optional hex color (e.g. #6366f1).",
        },
        workspaceId: { type: "string" },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_tag",
    description: "Delete a tag by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Tag ID." },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
];

async function folioFetch(method, path, body) {
  if (!FOLIO_API_KEY) {
    throw new Error(
      "FOLIO_API_KEY environment variable is not set. Create an API key in Folio -> Settings -> API & n8n."
    );
  }
  const res = await fetch(`${FOLIO_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${FOLIO_API_KEY}`,
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new Error(
      `Folio API ${method} ${path} failed (${res.status}): ${data?.error || text}`
    );
  }
  return data;
}

function buildQuery(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

async function callTool(name, args = {}) {
  switch (name) {
    case "list_workspaces":
      return folioFetch("GET", "/api/workspaces");

    case "list_folders":
      return folioFetch(
        "GET",
        `/api/folders${buildQuery({ workspaceId: args.workspaceId })}`
      );

    case "create_folder":
      return folioFetch("POST", "/api/folders", {
        name: args.name,
        parentId: args.parentId ?? null,
        workspaceId: args.workspaceId,
      });

    case "update_folder":
      return folioFetch("PATCH", `/api/folders/${encodeURIComponent(args.id)}`, {
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.parentId !== undefined ? { parentId: args.parentId } : {}),
        ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      });

    case "delete_folder":
      return folioFetch("DELETE", `/api/folders/${encodeURIComponent(args.id)}`);

    case "list_documents":
      return folioFetch(
        "GET",
        `/api/documents${buildQuery({
          workspaceId: args.workspaceId,
          filter: args.filter,
          folderId: args.folderId,
          tagId: args.tagId,
          sort: args.sort,
          order: args.order,
        })}`
      );

    case "get_document": {
      const data = await folioFetch(
        "GET",
        `/api/documents/${encodeURIComponent(args.id)}`
      );
      if (!args.includeHtml && data?.document) {
        const summary = { ...data.document };
        delete summary.htmlContent;
        return { document: summary };
      }
      return data;
    }

    case "search_documents":
      return folioFetch(
        "GET",
        `/api/search${buildQuery({
          q: args.query,
          workspaceId: args.workspaceId,
        })}`
      );

    case "create_document":
      return folioFetch("POST", "/api/documents", {
        htmlContent: args.htmlContent,
        title: args.title,
        folderId: args.folderId ?? null,
        tagNames: args.tagNames,
        allowExternalNetwork: args.allowExternalNetwork,
        workspaceId: args.workspaceId,
      });

    case "update_document": {
      const { id, ...patch } = args;
      return folioFetch(
        "PATCH",
        `/api/documents/${encodeURIComponent(id)}`,
        patch
      );
    }

    case "bulk_organize_documents":
      return folioFetch("POST", "/api/documents/bulk", {
        documentIds: args.documentIds,
        action: args.action,
        folderId: args.folderId,
        tagId: args.tagId,
      });

    case "list_tags":
      return folioFetch(
        "GET",
        `/api/tags${buildQuery({ workspaceId: args.workspaceId })}`
      );

    case "create_tag":
      return folioFetch("POST", "/api/tags", {
        name: args.name,
        color: args.color,
        workspaceId: args.workspaceId,
      });

    case "delete_tag":
      return folioFetch("DELETE", `/api/tags/${encodeURIComponent(args.id)}`);

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handleRequest(msg) {
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
          capabilities: {
            tools: {},
          },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
      return;
    }

    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const result = await callTool(toolName, toolArgs);
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(result, null, 2),
              },
            ],
          },
        });
      } catch (err) {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [
              {
                type: "text",
                text: err instanceof Error ? err.message : String(err),
              },
            ],
          },
        });
      }
      return;
    }

    send({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`,
      },
    });
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: err instanceof Error ? err.message : String(err),
      },
    });
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleRequest(msg);
  } catch {
    // Ignore malformed lines
  }
});
