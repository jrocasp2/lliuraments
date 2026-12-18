# Deliveries MCP server

Local Model Context Protocol server that lets an agent consult, add and remove class deliveries in `data/lliuraments.json` without editing the file by hand.

## Requirements

- Node.js with ES module support
- Dependencies declared in `package.json`: `@modelcontextprotocol/sdk` and `zod`

## Install

```sh
npm --prefix .agents/mcp/deliveries install
```

## Run

```sh
node .agents/mcp/deliveries/server.js
```

The server uses the MCP stdio transport. It resolves the data file path from `server.js` (`import.meta.url`), so it can be started from any working directory. The data file is read on every tool call and written as JSON with two-space indentation after changes.

## Tools

### `list_pending`

Optional input:

- `group` (string): return only students whose group matches this value.

Returns each selected student with the practices they have not delivered yet.

### `add_delivery`

Inputs:

- `studentId` (integer)
- `practiceId` (integer)
- `date` (string, `YYYY-MM-DD`)

Adds the delivery and saves the data file. Returns a clear error without saving anything if the student does not exist, the practice does not exist, the date is not a real calendar date in `YYYY-MM-DD` format, or the student already delivered that practice.

### `remove_delivery`

Inputs:

- `studentId` (integer)
- `practiceId` (integer)

Removes the delivery and saves the data file. Returns an error if that delivery does not exist.

## Tests

```sh
npm --prefix .agents/mcp/deliveries test
```

The pure logic functions (`isValidDate`, `listPending`, `addDelivery`, `removeDelivery`, `serializeData`) are exported from `server.js` and tested in `server.test.js` with in-memory sample data. The tests never read or modify `data/lliuraments.json`.

## OpenCode configuration

The server is registered in the project `opencode.json` under `mcp.servers.deliveries` as a local server with the command `["node", ".agents/mcp/deliveries/server.js"]`.
